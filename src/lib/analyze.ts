import { math, formatNum, sayNum, type Fn } from "./math";
import type { MathNode } from "mathjs";

export type View = { xmin: number; xmax: number; ymin: number; ymax: number };

export type LandmarkKind = "root" | "min" | "max" | "yint" | "gap";

export type Landmark = {
  kind: LandmarkKind;
  x: number;
  y: number;
  /** Short text for a button, e.g. "Crosses zero at x = 2" */
  label: string;
  /** Words to speak */
  spoken: string;
};

export type Curve = {
  xs: Float64Array;
  ys: Float64Array;
  view: View;
  landmarks: Landmark[];
  description: string;
  shape: string;
};

export const SAMPLES = 801;

export const DEFAULT_X: [number, number] = [-6, 6];

function niceRange(lo: number, hi: number): [number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [-10, 10];
  if (hi - lo < 1e-9) {
    lo -= 2;
    hi += 2;
  }
  const pad = (hi - lo) * 0.12;
  lo -= pad;
  hi += pad;
  const span = hi - lo;
  const step = span > 120 ? 20 : span > 60 ? 10 : span > 24 ? 5 : span > 8 ? 2 : 1;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

function sample(fn: Fn, xmin: number, xmax: number) {
  const xs = new Float64Array(SAMPLES);
  const ys = new Float64Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const x = xmin + ((xmax - xmin) * i) / (SAMPLES - 1);
    xs[i] = x;
    ys[i] = fn(x);
  }
  return { xs, ys };
}

/** Pick a y range that shows the interesting part, ignoring huge spikes near breaks. */
export function fitY(ys: Float64Array): [number, number] {
  const finite = Array.from(ys).filter((v) => Number.isFinite(v));
  if (finite.length === 0) return [-10, 10];
  finite.sort((a, b) => a - b);
  const q = (p: number) => finite[Math.min(finite.length - 1, Math.max(0, Math.round(p * (finite.length - 1))))];
  let lo = q(0.02);
  let hi = q(0.98);
  const full = finite[finite.length - 1] - finite[0];
  // Use the full range unless there are wild spikes.
  if (full < (hi - lo) * 3 + 1) {
    lo = finite[0];
    hi = finite[finite.length - 1];
  }
  // Keep zero in view when it is close, so crossings are heard.
  if (lo > 0 && lo < (hi - lo) * 0.6) lo = 0;
  if (hi < 0 && -hi < (hi - lo) * 0.6) hi = 0;
  return niceRange(lo, hi);
}

function bisect(fn: Fn, a: number, b: number): number {
  let fa = fn(a);
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2;
    const fm = fn(m);
    if (!Number.isFinite(fm)) return m;
    if (fm === 0) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else {
      b = m;
    }
  }
  return (a + b) / 2;
}

function refineExtreme(fn: Fn, a: number, b: number, kind: "min" | "max"): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a);
  let d = a + g * (b - a);
  const better = (p: number, q: number) => (kind === "min" ? p < q : p > q);
  for (let i = 0; i < 60; i++) {
    if (better(fn(c), fn(d))) b = d;
    else a = c;
    c = b - g * (b - a);
    d = a + g * (b - a);
  }
  return (a + b) / 2;
}

function snap(v: number): number {
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-6) return r;
  const r2 = Math.round(v * 100) / 100;
  if (Math.abs(v - r2) < 1e-7) return r2;
  return v;
}

function isJump(y0: number, y1: number, span: number): boolean {
  return Math.abs(y1 - y0) > span * 0.8;
}

/** Where the function stops having values, between a and b. */
function finiteEdge(fn: Fn, a: number, b: number, finiteAtA: boolean): number {
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    if (Number.isFinite(fn(m)) === finiteAtA) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** Where a jump (like tan at π/2) happens, between a and b. */
function jumpEdge(fn: Fn, a: number, b: number): number {
  let fa = fn(a);
  for (let i = 0; i < 50; i++) {
    const m = (a + b) / 2;
    const fm = fn(m);
    if (!Number.isFinite(fm)) return m;
    if (Math.sign(fm) === Math.sign(fa)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

export function findLandmarks(fn: Fn, xs: Float64Array, ys: Float64Array, view: View): Landmark[] {
  const span = view.ymax - view.ymin;
  const out: Landmark[] = [];
  const tol = (view.xmax - view.xmin) / (SAMPLES - 1);

  // Breaks: undefined points or jumps.
  for (let i = 1; i < SAMPLES; i++) {
    const a = ys[i - 1];
    const b = ys[i];
    const finiteA = Number.isFinite(a);
    const finiteB = Number.isFinite(b);
    let x: number | null = null;
    let edge: "start" | "stop" | null = null;
    if (finiteA !== finiteB) {
      x = snap(finiteEdge(fn, xs[i - 1], xs[i], finiteA));
      if (!finiteA) {
        let allNaN = true;
        for (let j = 0; j < i; j++) if (Number.isFinite(ys[j])) allNaN = false;
        if (allNaN) edge = "start";
      } else {
        let allNaN = true;
        for (let j = i; j < SAMPLES; j++) if (Number.isFinite(ys[j])) allNaN = false;
        if (allNaN) edge = "stop";
      }
    } else if (finiteA && finiteB && Math.sign(a) !== Math.sign(b) && isJump(a, b, span)) {
      x = snap(jumpEdge(fn, xs[i - 1], xs[i]));
    }
    if (x === null) continue;
    if (out.some((l) => l.kind === "gap" && Math.abs(l.x - (x as number)) < tol * 4)) continue;
    const label =
      edge === "start" ? `Starts at x = ${formatNum(x)}` : edge === "stop" ? `Stops at x = ${formatNum(x)}` : `Break at x = ${formatNum(x)}`;
    const spoken =
      edge === "start"
        ? `The graph starts at x equals ${sayNum(x)}. To the left of that it has no values.`
        : edge === "stop"
          ? `The graph stops at x equals ${sayNum(x)}.`
          : `The graph breaks at x equals ${sayNum(x)}.`;
    out.push({ kind: "gap", x, y: NaN, label, spoken });
  }
  const nearGap = (x: number) => out.some((l) => l.kind === "gap" && Math.abs(l.x - x) < tol * 3);

  // Roots.
  const roots: number[] = [];
  for (let i = 1; i < SAMPLES; i++) {
    const a = ys[i - 1];
    const b = ys[i];
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (a === 0) roots.push(xs[i - 1]);
    else if (Math.sign(a) !== Math.sign(b) && b !== 0 && !isJump(a, b, span)) roots.push(bisect(fn, xs[i - 1], xs[i]));
  }
  if (ys[SAMPLES - 1] === 0) roots.push(xs[SAMPLES - 1]);
  // Touching zero without crossing, like x² at 0.
  for (let i = 1; i < SAMPLES - 1; i++) {
    const a = Math.abs(ys[i - 1]);
    const b = Math.abs(ys[i]);
    const c = Math.abs(ys[i + 1]);
    if (![a, b, c].every(Number.isFinite)) continue;
    if (b <= a && b <= c && b < span * 0.002 && Math.sign(ys[i - 1]) === Math.sign(ys[i + 1])) {
      const kind = ys[i - 1] > 0 ? "min" : "max";
      const x = refineExtreme(fn, xs[i - 1], xs[i + 1], kind);
      if (Math.abs(fn(x)) < span * 1e-6) roots.push(x);
    }
  }
  for (const r0 of roots.sort((p, q) => p - q)) {
    const r = snap(r0);
    if (nearGap(r)) continue;
    if (out.some((l) => l.kind === "root" && Math.abs(l.x - r) < tol * 1.5)) continue;
    out.push({
      kind: "root",
      x: r,
      y: 0,
      label: `Crosses zero at x = ${formatNum(r)}`,
      spoken: `It crosses zero at x equals ${sayNum(r)}.`,
    });
  }

  // Turning points.
  for (let i = 1; i < SAMPLES - 1; i++) {
    const a = ys[i - 1];
    const b = ys[i];
    const c = ys[i + 1];
    if (![a, b, c].every(Number.isFinite)) continue;
    const d1 = b - a;
    const d2 = c - b;
    const flat = span * 1e-9;
    let kind: "min" | "max" | null = null;
    if (d1 < -flat && d2 >= -flat && !(Math.abs(d2) <= flat && i + 2 < SAMPLES && ys[i + 2] < c)) kind = "min";
    if (d1 > flat && d2 <= flat && !(Math.abs(d2) <= flat && i + 2 < SAMPLES && ys[i + 2] > c)) kind = "max";
    if (!kind) continue;
    if (isJump(a, b, span) || isJump(b, c, span)) continue;
    const x = snap(refineExtreme(fn, xs[i - 1], xs[i + 1], kind));
    if (nearGap(x)) continue;
    if (out.some((l) => (l.kind === "min" || l.kind === "max") && Math.abs(l.x - x) < tol * 2)) continue;
    const y = snap(fn(x));
    const word = kind === "min" ? "Lowest point" : "Highest point";
    out.push({
      kind,
      x,
      y,
      label: `${word} (${formatNum(x)}, ${formatNum(y)})`,
      spoken: `${kind === "min" ? "A low turning point" : "A high turning point"} at x equals ${sayNum(x)}, where y is ${sayNum(y)}.`,
    });
  }

  // Y-intercept.
  if (view.xmin <= 0 && view.xmax >= 0) {
    const y0 = snap(fn(0));
    if (Number.isFinite(y0)) {
      out.push({
        kind: "yint",
        x: 0,
        y: y0,
        label: `Meets the y-axis at y = ${formatNum(y0)}`,
        spoken: `It meets the y axis at y equals ${sayNum(y0)}.`,
      });
    }
  }

  return out.sort((p, q) => p.x - q.x);
}

type PolyInfo = { degree: number; coefficients: number[] } | null;

function polyInfo(node: MathNode): PolyInfo {
  try {
    const r = math.rationalize(node, {}, true) as unknown as {
      coefficients: number[];
      denominator: unknown;
    };
    if (r.denominator) return null;
    const c = r.coefficients.map(Number);
    if (c.length === 0) return { degree: 0, coefficients: [Number(node.evaluate())] };
    let degree = c.length - 1;
    while (degree > 0 && Math.abs(c[degree]) < 1e-12) degree--;
    return { degree, coefficients: c };
  } catch {
    return null;
  }
}

function usesFn(node: MathNode, names: string[]): boolean {
  let found = false;
  node.traverse((n) => {
    if (n.type === "FunctionNode") {
      const fn = (n as unknown as { fn: { name: string } }).fn;
      if (names.includes(fn?.name)) found = true;
    }
  });
  return found;
}

function hasDivisionByX(node: MathNode): boolean {
  let found = false;
  node.traverse((n) => {
    if (n.type === "OperatorNode" && (n as unknown as { op: string }).op === "/") {
      const b = (n as unknown as { args: MathNode[] }).args[1];
      let hasX = false;
      b.traverse((m) => {
        if (m.type === "SymbolNode" && (m as unknown as { name: string }).name === "x") hasX = true;
      });
      if (hasX) found = true;
    }
  });
  return found;
}

function slopeWords(m: number): string {
  const a = Math.abs(m);
  if (a < 0.4) return "gently";
  if (a <= 1.5) return "steadily";
  if (a <= 3) return "steeply";
  return "very steeply";
}

function symmetry(fn: Fn, view: View): "even" | "odd" | null {
  const r = Math.min(Math.abs(view.xmin), Math.abs(view.xmax));
  if (r <= 0) return null;
  let even = true;
  let odd = true;
  let count = 0;
  for (let i = 1; i <= 24; i++) {
    const x = (r * i) / 24;
    const a = fn(x);
    const b = fn(-x);
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    count++;
    const scale = Math.max(1, Math.abs(a));
    if (Math.abs(a - b) > 1e-7 * scale) even = false;
    if (Math.abs(a + b) > 1e-7 * scale) odd = false;
  }
  if (count < 6) return null;
  if (even && !odd) return "even";
  if (odd && !even) return "odd";
  return null;
}

function describeShape(node: MathNode, fn: Fn, view: View, lm: Landmark[]): { shape: string; text: string } {
  const poly = polyInfo(node);
  const roots = lm.filter((l) => l.kind === "root");
  const turns = lm.filter((l) => l.kind === "min" || l.kind === "max");
  const gaps = lm.filter((l) => l.kind === "gap");

  if (poly && poly.degree === 0) {
    const c = poly.coefficients[0];
    return { shape: "flat line", text: `A flat line. y is always ${sayNum(c)}, so the pitch never changes.` };
  }
  if (poly && poly.degree === 1) {
    const m = poly.coefficients[1];
    const dir = m > 0 ? "rises" : "falls";
    return {
      shape: "straight line",
      text: `A straight line that ${dir} ${slopeWords(m)} from left to right. Its slope is ${sayNum(m)}: every step of 1 to the right, y goes ${m > 0 ? "up" : "down"} by ${sayNum(Math.abs(m))}.`,
    };
  }
  if (poly && poly.degree === 2) {
    const a = poly.coefficients[2];
    return {
      shape: "parabola",
      text:
        a > 0
          ? "A U-shaped curve, called a parabola. It comes down, turns at its lowest point, and goes back up."
          : "An upside-down U, called a parabola. It goes up, turns at its highest point, and comes back down.",
    };
  }
  if (poly && poly.degree === 3) {
    return {
      shape: "cubic",
      text: `An S-shaped curve, called a cubic. It ${poly.coefficients[3] > 0 ? "starts low and ends high" : "starts high and ends low"}${turns.length ? `, with ${turns.length} turning point${turns.length > 1 ? "s" : ""} on the way` : ""}.`,
    };
  }
  if (poly) {
    return { shape: "polynomial", text: `A smooth curve of degree ${poly.degree} with ${turns.length} turning point${turns.length === 1 ? "" : "s"}.` };
  }
  if (usesFn(node, ["tan"])) {
    return { shape: "tan curve", text: "Repeating branches. Each one climbs and then breaks, and the pattern starts again." };
  }
  if (usesFn(node, ["sin", "cos"])) {
    const zs = roots.map((r) => r.x);
    let period = "";
    if (zs.length >= 3) {
      const gaps2: number[] = [];
      for (let i = 2; i < zs.length; i++) gaps2.push(zs[i] - zs[i - 2]);
      const p = gaps2.reduce((s, v) => s + v, 0) / gaps2.length;
      period = ` It repeats about every ${formatNum(p)} along x.`;
    }
    return { shape: "wave", text: `A wave that goes up and down again and again.${period}` };
  }
  if (usesFn(node, ["abs"])) {
    return { shape: "V shape", text: "A V shape with a sharp corner." };
  }
  if (gaps.length && hasDivisionByX(node)) {
    return { shape: "two branches", text: "Two separate pieces with a break between them. Near the break the values shoot far up or down." };
  }
  if (usesFn(node, ["exp"]) || /\be\s*\^/.test(node.toString())) {
    const a = fn(view.xmin);
    const b = fn(view.xmax);
    return {
      shape: "exponential",
      text: b > a ? "A curve that stays low and flat, then shoots up faster and faster." : "A curve that starts high and drops fast, then flattens out.",
    };
  }
  if (usesFn(node, ["sqrt"])) {
    return { shape: "square root curve", text: "A curve that starts at a point and rises, getting flatter as it goes." };
  }
  if (usesFn(node, ["log"])) {
    return { shape: "log curve", text: "A curve that rises fast at first, then flattens out." };
  }
  return { shape: "curve", text: `A curve with ${turns.length} turning point${turns.length === 1 ? "" : "s"}.` };
}

/** Choose an x range that shows where the interesting things happen. */
export function autoRange(fn: Fn, node: MathNode): [number, number] {
  const { xs, ys } = sample(fn, -10, 10);
  const view: View = { xmin: -10, xmax: 10, ymin: 0, ymax: 0 };
  [view.ymin, view.ymax] = fitY(ys);
  const lm = findLandmarks(fn, xs, ys, view).filter((l) => l.kind !== "yint");
  if (usesFn(node, ["sin", "cos", "tan"])) return [-7, 7];
  const poly = polyInfo(node);
  if (poly && poly.degree <= 1) return DEFAULT_X;
  if (lm.length === 0) return [-4, 4];
  const far = Math.max(...lm.map((l) => Math.abs(l.x)));
  const tight = poly && poly.degree >= 2;
  const r = Math.min(10, Math.max(tight ? 2.5 : 3, Math.round((far * (tight ? 1.15 : 1.3) + (tight ? 0.6 : 0.8)) * 2) / 2));
  return [-r, r];
}

export function analyze(fn: Fn, node: MathNode, xRange?: [number, number], yRange?: [number, number]): Curve {
  const [xmin, xmax] = xRange ?? autoRange(fn, node);
  const { xs, ys } = sample(fn, xmin, xmax);
  const [ymin, ymax] = yRange ?? fitY(ys);
  const view: View = { xmin, xmax, ymin, ymax };
  const landmarks = findLandmarks(fn, xs, ys, view);
  const { shape, text } = describeShape(node, fn, view, landmarks);

  const roots = landmarks.filter((l) => l.kind === "root");
  const turns = landmarks.filter((l) => l.kind === "min" || l.kind === "max");
  const yint = landmarks.find((l) => l.kind === "yint");
  const sym = symmetry(fn, view);

  const parts: string[] = [text];
  if (roots.length === 0) parts.push("It never crosses zero here.");
  else if (roots.length === 1) parts.push(`It crosses zero once, at x equals ${sayNum(roots[0].x)}.`);
  else if (roots.length <= 4)
    parts.push(`It crosses zero ${roots.length} times, at x equals ${roots.map((r) => sayNum(r.x)).join(", ").replace(/, ([^,]*)$/, " and $1")}.`);
  else parts.push(`It crosses zero ${roots.length} times between ${sayNum(xmin)} and ${sayNum(xmax)}.`);
  if (turns.length && turns.length <= 3) for (const t of turns) parts.push(t.spoken);
  if (yint) parts.push(yint.spoken);
  if (sym === "even") parts.push("The left half is a mirror image of the right half.");
  if (sym === "odd") parts.push("The left half is the right half flipped upside down.");

  return { xs, ys, view, landmarks, description: parts.join(" "), shape };
}
