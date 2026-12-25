import { create, all, type MathNode } from "mathjs";

export const math = create(all, { predictable: true });

export type Fn = (x: number) => number;

export type Parsed =
  | {
      ok: true;
      /** Normalised expression, e.g. "x^2 - 4" */
      expr: string;
      /** Pretty text for screens, e.g. "x² − 4" */
      pretty: string;
      /** Words for speech, e.g. "x squared minus 4" */
      spoken: string;
      fn: Fn;
      node: MathNode;
    }
  | { ok: false; error: string };

const FUNCS = new Set(["sin", "cos", "tan", "sqrt", "abs", "log", "log10", "exp"]);
const CONSTS = new Set(["x", "pi", "e"]);

/** Tidy up what a person typed: "y = 2x(x-1)" becomes "2x*(x-1)". */
export function normalise(input: string): string {
  let s = input.trim().toLowerCase();
  s = s
    .replace(/[−–—]/g, "-")
    .replace(/[×·]/g, "*")
    .replace(/÷/g, "/")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/π/g, "pi")
    .replace(/√\s*\(/g, "sqrt(")
    .replace(/√\s*([a-z0-9.]+)/g, "sqrt($1)");
  // Remove "y =", "f(x) =", "y equals" at the start.
  s = s.replace(/^\s*(y|f\s*\(\s*x\s*\))\s*(=|equals)\s*/, "");
  s = s.replace(/^\s*=\s*/, "");
  s = s.replace(/\bln\b/g, "log");
  // "x(" means multiply, not call x as a function.
  s = s.replace(/(^|[^a-z])x\s*\(/g, "$1x*(");
  // "sin x" means sin(x).
  s = s.replace(/\b(sin|cos|tan|sqrt|abs|log|exp)\s+(-?[a-z0-9.]+(\^[0-9.]+)?)/g, "$1($2)");
  return s;
}

function checkSymbols(node: MathNode): string | null {
  let problem: string | null = null;
  node.traverse((n, _path, parent) => {
    if (problem) return;
    if (n.type === "SymbolNode") {
      const name = (n as unknown as { name: string }).name;
      const isFnName =
        parent &&
        parent.type === "FunctionNode" &&
        (parent as unknown as { fn: MathNode }).fn === n;
      if (isFnName) {
        if (!FUNCS.has(name)) problem = `Hearboard doesn't know the function "${name}".`;
      } else if (!CONSTS.has(name)) {
        problem = `Use x as the letter. "${name}" isn't something Hearboard can graph.`;
      }
    }
    if (n.type === "AssignmentNode" || n.type === "FunctionAssignmentNode") {
      problem = "Type only the right-hand side, like x^2 - 4.";
    }
  });
  return problem;
}

export function parse(input: string): Parsed {
  const raw = normalise(input);
  if (!raw) return { ok: false, error: "Type an equation, like x^2 - 4." };
  if (raw.length > 120) return { ok: false, error: "That equation is too long." };
  if (/[=<>]/.test(raw)) return { ok: false, error: "Type only what y equals, like 2x + 1." };
  let node: MathNode;
  try {
    node = math.parse(raw);
  } catch {
    return { ok: false, error: "Hearboard couldn't read that. Try something like 2x + 1." };
  }
  const symbolProblem = checkSymbols(node);
  if (symbolProblem) return { ok: false, error: symbolProblem };
  let compiled: { evaluate: (scope: Record<string, number>) => unknown };
  try {
    compiled = node.compile();
  } catch {
    return { ok: false, error: "Hearboard couldn't read that. Try something like 2x + 1." };
  }
  const fn: Fn = (x: number) => {
    try {
      const v = compiled.evaluate({ x });
      return typeof v === "number" && Number.isFinite(v) ? v : NaN;
    } catch {
      return NaN;
    }
  };
  // Must give a number somewhere.
  let anyFinite = false;
  for (let x = -10; x <= 10; x += 0.37) {
    if (Number.isFinite(fn(x))) {
      anyFinite = true;
      break;
    }
  }
  if (!anyFinite) return { ok: false, error: "That doesn't give any numbers between −10 and 10." };
  // Compact form for links: drop spaces, except between two letters ("pi x").
  const expr = node
    .toString({ implicit: "hide" })
    .replace(/\s+/g, (m: string, off: number, str: string) => (/[a-z]/.test(str[off - 1] ?? "") && /[a-z]/.test(str[off + m.length] ?? "") ? " " : ""));
  return { ok: true, expr, pretty: prettify(hideTimes(node)), spoken: toSpeech(node), fn, node };
}

/**
 * Write multiplication the way a textbook does: 2 * x becomes 2x, and x * (x - 1) becomes x(x - 1).
 * Anything that could be misread, like x^4 * x or x / 2 * x, keeps its times sign.
 * Only for the screen: speech keeps "times", which is clearer by ear.
 */
function hideTimes(root: MathNode): MathNode {
  return root.transform((node) => {
    if (node.type !== "OperatorNode") return node;
    const { op, args, implicit } = node as unknown as { op: string; args: MathNode[]; implicit: boolean };
    if (op !== "*" || implicit || args.length !== 2) return node;
    const [a, b] = args;
    const power = b as unknown as { op?: string; args?: MathNode[] };
    const head = b.type === "OperatorNode" && power.op === "^" && power.args ? power.args[0] : b;
    const minus = a as unknown as { fn?: string; args?: MathNode[] };
    const size = a.type === "OperatorNode" && minus.fn === "unaryMinus" && minus.args ? minus.args[0] : a;
    const number = size.type === "ConstantNode" && ["SymbolNode", "FunctionNode", "ParenthesisNode"].includes(head.type);
    const bracket = a.type === "SymbolNode" && (a as unknown as { name: string }).name === "x" && head.type === "ParenthesisNode";
    return number || bracket ? new math.OperatorNode("*", "multiply", args, true) : node;
  });
}

/** Display text: x^2 - 4 becomes x² − 4 */
export function prettify(node: MathNode): string {
  let s = node.toString({ implicit: "hide", parenthesis: "auto" });
  s = s
    .replace(/\s*\^\s*2(?![\d.])/g, "²")
    .replace(/\s*\^\s*3(?![\d.])/g, "³")
    .replace(/\s*\^\s*/g, "^")
    .replace(/(\d)\s+(?![a-z]+\d*\()(?=[a-z(])/g, "$1")
    .replace(/\)\s+\(/g, ")(")
    .replace(/x\s+\(/g, "x(")
    .replace(/\s*\*\s*/g, " × ")
    .replace(/(?<![a-z])pi\b/g, "π")
    .replace(/sqrt/g, "√")
    .replace(/(?<![a-z])log\(/g, "ln(")
    .replace(/-/g, "−");
  return s;
}

function numWords(v: number): string {
  if (Number.isInteger(v)) return String(v);
  const r = Math.round(v * 1000) / 1000;
  if (r === 0.5) return "a half";
  return String(r);
}

function isSimple(n: MathNode): boolean {
  return n.type === "ConstantNode" || n.type === "SymbolNode";
}

function unwrap(n: MathNode): MathNode {
  let cur = n;
  while (cur.type === "ParenthesisNode") cur = (cur as unknown as { content: MathNode }).content;
  return cur;
}

/** Words a screen reader or speech voice can say: "x squared minus 4". */
export function toSpeech(node: MathNode): string {
  const n = node as unknown as {
    type: string;
    value?: number;
    name?: string;
    op?: string;
    fn?: string | { name: string };
    args?: MathNode[];
    implicit?: boolean;
    content?: MathNode;
  };
  switch (n.type) {
    case "ConstantNode":
      return numWords(Number(n.value));
    case "SymbolNode":
      return n.name === "pi" ? "pi" : String(n.name);
    case "ParenthesisNode": {
      const inner = unwrap(node);
      if (isSimple(inner)) return toSpeech(inner);
      return `bracket ${toSpeech(inner)}, close bracket`;
    }
    case "FunctionNode": {
      const name = typeof n.fn === "string" ? n.fn : n.fn?.name;
      const arg = n.args?.[0];
      const a = arg ? toSpeech(unwrap(arg)) : "";
      const simple = arg ? isSimple(unwrap(arg)) : true;
      switch (name) {
        case "sqrt":
          return simple ? `the square root of ${a}` : `the square root of ${a}, end root`;
        case "sin":
          return `sine of ${a}`;
        case "cos":
          return `cosine of ${a}`;
        case "tan":
          return `tan of ${a}`;
        case "abs":
          return simple ? `the absolute value of ${a}` : `the absolute value of ${a}, end`;
        case "log":
          return `the natural log of ${a}`;
        case "log10":
          return `log of ${a}`;
        case "exp":
          return `e to the power ${a}`;
        default:
          return `${name} of ${a}`;
      }
    }
    case "OperatorNode": {
      const args = n.args ?? [];
      const [a, b] = args;
      switch (n.op) {
        case "-":
          if (args.length === 1) return `negative ${toSpeech(a)}`;
          return `${toSpeech(a)} minus ${toSpeech(b)}`;
        case "+":
          if (args.length === 1) return toSpeech(a);
          return `${toSpeech(a)} plus ${toSpeech(b)}`;
        case "*":
          return n.implicit ? `${toSpeech(a)} ${toSpeech(b)}` : `${toSpeech(a)} times ${toSpeech(b)}`;
        case "/":
          if (isSimple(unwrap(a)) && isSimple(unwrap(b))) return `${toSpeech(a)} over ${toSpeech(b)}`;
          return `the fraction ${toSpeech(unwrap(a))}, over ${toSpeech(unwrap(b))}, end fraction`;
        case "^": {
          const base = toSpeech(a);
          const e = unwrap(b);
          if (e.type === "ConstantNode") {
            const v = Number((e as unknown as { value: number }).value);
            if (v === 2) return `${base} squared`;
            if (v === 3) return `${base} cubed`;
            return `${base} to the power ${numWords(v)}`;
          }
          if (isSimple(e)) return `${base} to the power ${toSpeech(e)}`;
          return `${base} to the power of ${toSpeech(e)}, end power`;
        }
        default:
          return args.map((x) => toSpeech(x)).join(` ${n.op} `);
      }
    }
    default:
      return node.toString();
  }
}

const NUMBER_WORDS: Record<string, string> = {
  zero: "0",
  one: "1",
  two: "2",
  to: "2",
  too: "2",
  three: "3",
  four: "4",
  for: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  half: "0.5",
  fourth: "4",
  fifth: "5",
};

/** Turn speech like "y equals two x squared minus four" into "2x^2 - 4". */
export function spokenToMath(text: string): string {
  let s = ` ${text.toLowerCase()} `;
  s = s.replace(/[,?!]/g, " ");
  s = s
    .replace(/\b(plot|graph|draw|show me|show|play|hear)\b/g, " ")
    .replace(/\b(y|why)\s+(equals|equal|is|=)\b/g, " ")
    .replace(/\bf of x (equals|is)\b/g, " ")
    .replace(/\bequals\b/g, " ");
  s = s
    .replace(/\bex\b/g, "x")
    .replace(/\bx's\b/g, "x")
    .replace(/\bsquare root of\b/g, " sqrt ")
    .replace(/\broot\b/g, " sqrt ")
    .replace(/\b(sine|sign)\s+of\b/g, " sin ")
    .replace(/\b(sine|sign)\b/g, " sin ")
    .replace(/\bcosine\s+of\b/g, " cos ")
    .replace(/\bcosine\b/g, " cos ")
    .replace(/\b(tan|tangent)\s+of\b/g, " tan ")
    .replace(/\babsolute value of\b/g, " abs ")
    .replace(/\bnatural log of\b/g, " ln ")
    .replace(/\blog of\b/g, " ln ")
    .replace(/\bsquared\b/g, " ^2 ")
    .replace(/\bcubed\b/g, " ^3 ")
    .replace(/\b(to the power of|to the power|raised to the power of|raised to)\b/g, " ^ ")
    .replace(/\bto the\s+(\d+|[a-z]+)(st|nd|rd|th)?\b/g, " ^ $1 ")
    .replace(/\b(plus|add)\b/g, " + ")
    .replace(/\b(minus|take away|subtract)\b/g, " - ")
    .replace(/\bnegative\b/g, " - ")
    .replace(/\b(times|multiplied by|into)\b/g, " * ")
    .replace(/\b(divided by|over)\b/g, " / ")
    .replace(/\b(open bracket|open parenthesis|bracket)\b/g, " ( ")
    .replace(/\b(close bracket|close parenthesis|end bracket)\b/g, " ) ")
    .replace(/\bpie\b/g, " pi ");
  s = s.replace(/\b([a-z]+)\b/g, (w) => NUMBER_WORDS[w] ?? w);
  s = s.replace(/\s+/g, " ").trim();
  // "2 x" -> "2x" is fine for the parser; "x 2" is not.
  return s;
}

export function formatNum(v: number): string {
  if (!Number.isFinite(v)) return "undefined";
  const r = Math.abs(v) < 1e-9 ? 0 : v;
  if (Math.abs(r - Math.round(r)) < 1e-6) return String(Math.round(r)).replace("-", "−");
  const fixed = Math.abs(r) >= 10 ? r.toFixed(1) : r.toFixed(2);
  return fixed.replace(/0+$/, "").replace(/\.$/, "").replace("-", "−");
}

/** Number as a speech voice should say it. */
export function sayNum(v: number): string {
  if (!Number.isFinite(v)) return "undefined";
  const r = Math.abs(v) < 1e-9 ? 0 : v;
  const exact = Math.abs(r * 100 - Math.round(r * 100)) < 1e-6;
  const txt = formatNum(Math.abs(r)).replace("−", "");
  const sign = r < 0 ? "negative " : "";
  return `${exact ? "" : "about "}${sign}${txt}`;
}
