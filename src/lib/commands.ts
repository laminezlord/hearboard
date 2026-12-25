import { parse, spokenToMath } from "./math";

export type Command =
  | { type: "play" | "stop" | "describe" | "roots" | "turning" | "yint" | "slower" | "faster" | "explore" | "help" | "zoom-in" | "zoom-out" }
  | { type: "equation"; input: string };

const WORDS: [RegExp, Command["type"]][] = [
  [/^(play|play it|again|play again|replay|listen)$/, "play"],
  [/^(stop|pause|quiet|be quiet)$/, "stop"],
  [/^(describe|describe it|what is it|what is this|tell me about it|what does it look like)$/, "describe"],
  [/(next )?(root|roots|zero|zeros|zeroes|crossing|crosses zero|where does it cross)/, "roots"],
  [/(turning point|turning|lowest|highest|top|bottom|vertex|maximum|minimum)/, "turning"],
  [/(y intercept|y-intercept|y axis|y-axis)/, "yint"],
  [/^(slower|slow down|slow)$/, "slower"],
  [/^(faster|speed up|fast)$/, "faster"],
  [/^(explore|explorer)$/, "explore"],
  [/^(help|what can i say|commands)$/, "help"],
  [/^(zoom in|closer)$/, "zoom-in"],
  [/^(zoom out|further|wider)$/, "zoom-out"],
];

/** Work out what the person said: a command, or an equation to plot. */
export function interpret(alternatives: string[]): Command | null {
  for (const raw of alternatives) {
    const t = raw.toLowerCase().trim().replace(/[.!?]/g, "");
    for (const [re, type] of WORDS) if (re.test(t) && !/\bx\b/.test(t)) return { type } as Command;
  }
  for (const raw of alternatives) {
    const m = spokenToMath(raw);
    const p = parse(m);
    if (p.ok) return { type: "equation", input: m };
  }
  return null;
}

export const VOICE_HELP =
  "Say an equation, like: y equals x squared minus 4. Or say play, stop, describe, roots, turning point, y intercept, slower, faster, zoom in or zoom out.";
