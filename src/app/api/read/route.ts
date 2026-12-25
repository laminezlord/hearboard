import { parse } from "@/lib/math";

/*
  Reads equations from a photo with Gemini.
  Set GEMINI_API_KEY in the environment. GEMINI_MODELS can list models to try, comma separated.
  If one model is busy, out of free quota or missing, the next one is tried.
*/

const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.1-flash-lite", "gemini-flash-lite-latest"];

const PROMPT = `You are helping a teacher of blind students. Find every equation in this image that defines y as a function of x
(for example "y = x² − 4", "f(x) = 2x + 1", "y = sin x"). For each one, give:
- original: the equation exactly as written, in plain text
- expression: only the right-hand side, written for a calculator, using x as the variable, ^ for powers, * where needed,
  and these functions only: sin, cos, tan, sqrt, abs, log (natural log), exp. Use pi for π.
Skip anything that is not a function of x, such as plain numbers, inequalities, or equations with other letters.
Return at most 12.`;

const SCHEMA = {
  type: "OBJECT",
  properties: {
    functions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { original: { type: "STRING" }, expression: { type: "STRING" } },
        required: ["original", "expression"],
      },
    },
  },
  required: ["functions"],
};

const hits = new Map<string, number[]>();
function limited(ip: string): boolean {
  const now = Date.now();
  const list = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 8;
}

function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json({ error: "Photo reading isn't switched on for this site yet. Type the equations instead." }, 503);

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return json({ error: "Too many photos in a minute. Wait a moment and try again." }, 429);

  let image = "";
  try {
    const body = (await request.json()) as { image?: string };
    image = body.image ?? "";
  } catch {
    return json({ error: "That photo didn't arrive. Try again." }, 400);
  }
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(image);
  if (!m) return json({ error: "Send a JPEG, PNG or WebP photo." }, 400);
  if (m[2].length > 6_000_000) return json({ error: "That photo is too big." }, 413);

  const models = (process.env.GEMINI_MODELS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const list = models.length ? models : DEFAULT_MODELS;
  const payload = {
    contents: [{ role: "user", parts: [{ text: PROMPT }, { inlineData: { mimeType: m[1], data: m[2] } }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
  };

  let lastStatus = 0;
  for (const model of list) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(25_000),
      });
    } catch {
      lastStatus = 504;
      continue;
    }
    lastStatus = res.status;
    if (!res.ok) {
      // Busy, out of free quota, or not available: try the next model.
      console.warn(`[read] ${model} returned ${res.status}, trying the next model`);
      continue;
    }
    try {
      const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
      const out = JSON.parse(text) as { functions?: { original: string; expression: string }[] };
      const seen = new Set<string>();
      const functions = (out.functions ?? [])
        .map((f) => ({ original: String(f.original).slice(0, 80), p: parse(String(f.expression)) }))
        .filter((f) => f.p.ok)
        .map((f) => ({ original: f.original, expr: f.p.ok ? f.p.expr : "" }))
        .filter((f) => (seen.has(f.expr) ? false : (seen.add(f.expr), true)));
      return json({ functions, model });
    } catch {
      console.warn(`[read] ${model} gave an answer that couldn't be used`);
      continue;
    }
  }
  return json(
    { error: lastStatus === 429 ? "The AI is busy right now. Try again in a minute, or type the equations." : "Couldn't read the photo. Type the equations instead." },
    503,
  );
}
