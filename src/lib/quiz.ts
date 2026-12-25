export type Level = "lines" | "curves" | "mixed";

export type Question = {
  id: string;
  kind: "which" | "roots" | "direction";
  prompt: string;
  /** The equation that is played. */
  eq: string;
  x: [number, number];
  y: [number, number];
  options: string[];
  answer: number;
  explain: string;
};

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const shuffle = <T,>(a: T[]): T[] => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function fmt(n: number) {
  return n < 0 ? `− ${Math.abs(n)}` : `+ ${n}`;
}

function line(m: number, c: number): { eq: string; text: string } {
  const mt = m === 1 ? "x" : m === -1 ? "−x" : `${m < 0 ? "−" : ""}${Math.abs(m)}x`;
  const eqm = m === 1 ? "x" : m === -1 ? "-x" : `${m}x`;
  if (c === 0) return { eq: eqm, text: `y = ${mt}` };
  return { eq: `${eqm} ${c < 0 ? "-" : "+"} ${Math.abs(c)}`, text: `y = ${mt} ${fmt(c)}` };
}

function para(a: 1 | -1, h: number, k: number): { eq: string; text: string } {
  const inner = h === 0 ? "x" : `(x ${h > 0 ? "−" : "+"} ${Math.abs(h)})`;
  const innerEq = h === 0 ? "x" : `(x ${h > 0 ? "-" : "+"} ${Math.abs(h)})`;
  const sq = `${a < 0 ? "−" : ""}${inner}²`;
  const sqEq = `${a < 0 ? "-" : ""}${innerEq}^2`;
  if (k === 0) return { eq: sqEq, text: `y = ${sq}` };
  return { eq: `${sqEq} ${k < 0 ? "-" : "+"} ${Math.abs(k)}`, text: `y = ${sq} ${fmt(k)}` };
}

const LV: { x: [number, number]; y: [number, number] } = { x: [-5, 5], y: [-12, 12] };
const PV: { x: [number, number]; y: [number, number] } = { x: [-4, 4], y: [-10, 14] };

function whichLine(): Question {
  const m = pick([-3, -2, -1, -0.5, 0.5, 1, 2, 3]);
  const c = pick([-4, -2, 0, 2, 4]);
  const target = line(m, c);
  const others = [line(-m, c), line(m === 0.5 || m === -0.5 ? m * 6 : m / Math.abs(m) * 0.5, c)];
  const opts = shuffle([target.text, ...others.map((o) => o.text)]);
  return {
    id: `wl${m}${c}${Math.random()}`,
    kind: "which",
    prompt: "Listen. Which equation made this sound?",
    eq: target.eq,
    ...LV,
    options: opts,
    answer: opts.indexOf(target.text),
    explain: `It was ${target.text}. The pitch ${m > 0 ? "rose" : "fell"} ${Math.abs(m) >= 2 ? "steeply" : Math.abs(m) <= 0.5 ? "gently" : "steadily"}.`,
  };
}

function directionLine(): Question {
  const m = pick([-3, -2, -1, -0.5, 0, 0.5, 1, 2, 3]);
  const c = pick([-3, 0, 3]);
  const t = line(m, c);
  const opts = ["Going up", "Going down", "Flat"];
  const answer = m > 0 ? 0 : m < 0 ? 1 : 2;
  return {
    id: `dl${m}${c}${Math.random()}`,
    kind: "direction",
    prompt: "Listen. Is this line going up, going down, or flat?",
    eq: m === 0 ? String(c) : t.eq,
    ...LV,
    options: opts,
    answer,
    explain: m === 0 ? `It was y = ${c}. The note never changed.` : `It was ${t.text}. The pitch ${m > 0 ? "climbed" : "dropped"} from left to right.`,
  };
}

function whichPara(): Question {
  const a = pick([1, -1] as const);
  const h = pick([-2, 0, 2]);
  const k = a > 0 ? pick([-4, -1, 0, 2]) : pick([4, 1, 0, -2]);
  const target = para(a, h, k);
  const flip = para(a === 1 ? -1 : 1, h, -k);
  const shift = para(a, h === 0 ? 2 : -h, k);
  const opts = shuffle([target.text, flip.text, shift.text]);
  return {
    id: `wp${a}${h}${k}${Math.random()}`,
    kind: "which",
    prompt: "Listen. Which equation made this sound?",
    eq: target.eq,
    ...PV,
    options: opts,
    answer: opts.indexOf(target.text),
    explain: `It was ${target.text}. ${a > 0 ? "It went down to a low knock, then back up" : "It rose to a high knock, then came down"}, and the turn came at x = ${h}.`,
  };
}

function countRoots(): Question {
  const pool: { eq: string; text: string; n: number; why: string }[] = [
    { eq: "x^2 - 4", text: "y = x² − 4", n: 2, why: "It crosses zero at −2 and 2." },
    { eq: "x^2 - 9", text: "y = x² − 9", n: 2, why: "It crosses zero at −3 and 3." },
    { eq: "x^2 + 2", text: "y = x² + 2", n: 0, why: "It stays above zero, so no bell rings." },
    { eq: "-x^2 - 1", text: "y = −x² − 1", n: 0, why: "It stays below zero the whole time." },
    { eq: "(x - 1)^2", text: "y = (x − 1)²", n: 1, why: "It just touches zero at x = 1." },
    { eq: "x^3 - 4x", text: "y = x³ − 4x", n: 3, why: "It crosses zero at −2, 0 and 2." },
    { eq: "x + 2", text: "y = x + 2", n: 1, why: "A sloping line crosses zero once, at −2." },
    { eq: "x^3 - x", text: "y = x³ − x", n: 3, why: "It crosses zero at −1, 0 and 1." },
  ];
  const q = pick(pool);
  return {
    id: `cr${q.eq}${Math.random()}`,
    kind: "roots",
    prompt: "Listen and count the bells. How many times does it cross zero?",
    eq: q.eq,
    ...PV,
    options: ["No times", "Once", "Twice", "Three times"],
    answer: q.n,
    explain: `It was ${q.text}. ${q.why}`,
  };
}

export function nextQuestion(level: Level): Question {
  if (level === "lines") return pick([whichLine, directionLine, whichLine])();
  if (level === "curves") return pick([whichPara, countRoots, countRoots])();
  return pick([whichLine, directionLine, whichPara, countRoots])();
}
