"use client";

import { useMemo, useRef, useState, useSyncExternalStore, type ChangeEvent } from "react";
import { analyze } from "@/lib/analyze";
import { parse } from "@/lib/math";
import { renderWav, SPEED_SECONDS } from "@/lib/sound";
import { getSettings } from "@/lib/settings";
import { announce } from "@/lib/speech";

type ReadResult = { expr: string; original: string }[];

async function shrink(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const max = 1400;
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const noop = () => () => {};

export default function TeachersView() {
  const origin = useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
  const [text, setText] = useState("x^2 - 4\n2x + 1\n-x^2 + 4\nsin(x)");
  const [title, setTitle] = useState("Graphs homework");
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [found, setFound] = useState<ReadResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const lines = useMemo(
    () =>
      text
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20)
        .map((s) => ({ raw: s, p: parse(s) })),
    [text],
  );
  const valid = lines.filter((l) => l.p.ok);
  const link = useMemo(() => {
    if (!origin || !valid.length) return "";
    const set = valid.map((l) => (l.p.ok ? l.p.expr : "")).join("|");
    const q = new URLSearchParams({ set });
    if (title.trim()) q.set("title", title.trim());
    return `${origin}/?${q.toString()}`;
  }, [origin, valid, title]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      void announce("Student link copied. Paste it into WhatsApp or your class group.");
    } catch {
      void announce("Couldn't copy. Select the link and copy it.");
    }
  };

  const save = async (raw: string) => {
    const p = parse(raw);
    if (!p.ok) return;
    const curve = analyze(p.fn, p.node);
    const s = getSettings();
    const blob = await renderWav(curve, { duration: SPEED_SECONDS[s.speed], ticks: s.ticks });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `hearboard-${p.expr.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "graph"}.wav`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    void announce(`Saved the sound of y equals ${p.spoken}.`);
  };

  const readImage = async (dataUrl: string) => {
    setReading(true);
    setReadError(null);
    setFound(null);
    setPreview(dataUrl);
    void announce("Reading the photo. This takes a few seconds.");
    try {
      const res = await fetch("/api/read", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = (await res.json()) as { functions?: ReadResult; error?: string };
      if (!res.ok || !data.functions) throw new Error(data.error || "Couldn't read the photo.");
      setFound(data.functions);
      void announce(
        data.functions.length
          ? `Found ${data.functions.length} equation${data.functions.length > 1 ? "s" : ""}. Add them to the set below.`
          : "No graphable equations found in that photo.",
      );
    } catch (e) {
      const m = e instanceof Error ? e.message : "Couldn't read the photo.";
      setReadError(m);
      void announce(m);
    } finally {
      setReading(false);
    }
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    await readImage(await shrink(f));
    if (fileRef.current) fileRef.current.value = "";
  };

  const trySample = async () => {
    const blob = await (await fetch("/sample-worksheet.jpg")).blob();
    await readImage(await shrink(new File([blob], "sample.jpg", { type: blob.type })));
  };

  const add = (expr: string) => {
    setText((t) => (t.trim() ? `${t.trim()}\n${expr}` : expr));
    void announce("Added to the set.");
  };

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8 lg:pt-12">
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <div>
          <h1 className="text-[2.6rem] font-extrabold leading-tight tracking-tight">For teachers</h1>
          <p className="mt-3 text-lg text-chalk-dim">
            Make a set of graphs and send one link. Your student opens it on any phone and hears each graph, ready to explore. No account,
            no app to install.
          </p>
        </div>

        <div className="flex flex-col gap-10">
          <section aria-labelledby="set-h" className="flex flex-col gap-4">
            <h2 id="set-h" className="text-2xl font-bold">
              1. Make a set
            </h2>
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Title</span>
              <input className="field font-sans text-lg" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} />
            </label>
            <label className="flex flex-col gap-2">
              <span className="font-semibold">Equations, one per line</span>
              <textarea className="field min-h-40 text-lg" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
            </label>
            <ul className="flex flex-col gap-2" aria-label="Checked equations">
              {lines.map((l, i) => (
                <li key={i} className="flex flex-wrap items-center gap-3">
                  {l.p.ok ? (
                    <>
                      <span className="text-xl font-bold tabular-nums">y = {l.p.pretty}</span>
                      <button type="button" className="btn btn-quiet min-h-9 py-1 text-base" onClick={() => void save(l.raw)}>
                        Save the sound<span className="sr-only"> of y equals {l.p.spoken}</span>
                      </button>
                    </>
                  ) : (
                    <span className="text-danger">
                      Line {i + 1}, “{l.raw}”: {l.p.error}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="send-h" className="flex flex-col gap-3">
            <h2 id="send-h" className="text-2xl font-bold">
              2. Send it
            </h2>
            {link ? (
              <>
                <p className="break-all rounded-xl bg-board-deep/70 p-3 font-mono text-sm">{link}</p>
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn btn-primary" onClick={copy}>
                    Copy student link
                  </button>
                  <a className="btn" href={link}>
                    Open it as a student
                  </a>
                </div>
              </>
            ) : (
              <p className="text-chalk-dim">Add at least one equation that works.</p>
            )}
          </section>

          <section aria-labelledby="photo-h" className="flex flex-col gap-3">
            <h2 id="photo-h" className="text-2xl font-bold">
              Or snap a worksheet
            </h2>
            <p className="text-chalk-dim">
              Take a photo of a textbook page or the board. AI finds the equations in it, and you check them before adding them.
            </p>
            <div className="flex flex-wrap gap-2">
              <label className="btn btn-primary cursor-pointer focus-within:outline focus-within:outline-3 focus-within:outline-chalk">
                {reading ? "Reading…" : "Take or choose a photo"}
                <input ref={fileRef} type="file" accept="image/*" capture="environment" className="sr-only" onChange={onFile} disabled={reading} />
              </label>
              <button type="button" className="btn" onClick={trySample} disabled={reading}>
                Try a sample worksheet
              </button>
            </div>
            {preview && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="The photo being read" className="max-h-56 w-auto self-start rounded-xl border-2 border-white/15" />
            )}
            {readError && (
              <p role="alert" className="text-danger">
                {readError}
              </p>
            )}
            {found && found.length > 0 && (
              <ul className="flex flex-col gap-2" aria-label="Equations found in the photo">
                {found.map((f) => {
                  const p = parse(f.expr);
                  return (
                    <li key={f.expr} className="flex flex-wrap items-center gap-3">
                      <span className="text-xl font-bold tabular-nums">y = {p.ok ? p.pretty : f.expr}</span>
                      <span className="text-sm text-chalk-dim">read as “{f.original}”</span>
                      <button type="button" className="btn min-h-9 py-1 text-base" onClick={() => add(f.expr)}>
                        Add to set<span className="sr-only">: y equals {p.ok ? p.spoken : f.expr}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
