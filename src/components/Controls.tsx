"use client";

import type { Curve, LandmarkKind } from "@/lib/analyze";
import { engine } from "@/lib/sound";
import { PlayIcon, StopIcon } from "./Icons";
import type { Player } from "./usePlayer";

export function PlayButton({
  player,
  label = "Play the graph",
  big = true,
  className = "",
}: {
  player: Player;
  label?: string;
  big?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={`btn btn-primary ${big ? "min-h-14 px-6 text-xl" : ""} ${className}`}
      onClick={() => player.toggle()}
      aria-keyshortcuts="Space"
    >
      {player.playing ? <StopIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6" />}
      {player.playing ? "Stop" : label}
    </button>
  );
}

const ICON: Record<LandmarkKind, string> = {
  root: "bg-root rounded-full",
  min: "bg-turn rotate-45",
  max: "bg-turn rotate-45",
  yint: "border-2 border-chalk rounded-full",
  gap: "border-l-2 border-dashed border-root",
};

/** Buttons for each landmark: press one to hear and jump there. */
export function LandmarkList({ curve, player }: { curve: Curve; player: Player }) {
  if (!curve.landmarks.length) return <p className="text-chalk-dim">No landmarks in this view.</p>;
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Landmarks">
      {curve.landmarks.slice(0, 14).map((l) => (
        <li key={`${l.kind}${l.x}`}>
          <button
            type="button"
            className="btn min-h-10 border-white/25 px-3 py-1.5 text-base font-semibold"
            onClick={() => player.goTo(l.x, l.spoken, l.kind)}
          >
            <span className={`inline-block h-3 w-3 shrink-0 ${ICON[l.kind]}`} aria-hidden="true" />
            {l.label}
          </button>
        </li>
      ))}
    </ul>
  );
}

const KEY_ROWS: { sound: string; meaning: string; demo: () => void }[] = [
  {
    sound: "Pitch",
    meaning: "How high the graph is. Higher on the board, higher note.",
    demo: () => {
      const v = { xmin: 0, xmax: 1, ymin: 0, ymax: 1 };
      engine.blip(0.5, 0.1, v);
      setTimeout(() => engine.blip(0.5, 0.5, v), 260);
      setTimeout(() => engine.blip(0.5, 0.95, v), 520);
    },
  },
  {
    sound: "Left to right",
    meaning: "x. The sound starts in your left ear and ends in your right.",
    demo: () => {
      const v = { xmin: 0, xmax: 1, ymin: 0, ymax: 1 };
      engine.blip(0, 0.5, v);
      setTimeout(() => engine.blip(1, 0.5, v), 320);
    },
  },
  {
    sound: "Smooth or buzzy",
    meaning: "Smooth is above zero. Buzzy is below zero.",
    demo: () => {
      const v = { xmin: 0, xmax: 1, ymin: -1, ymax: 1 };
      engine.blip(0.5, 0.4, v);
      setTimeout(() => engine.blip(0.5, -0.4, v), 320);
    },
  },
  { sound: "Bell", meaning: "The graph crosses zero. That's a root.", demo: () => engine.earcon("root") },
  { sound: "Low knock", meaning: "A lowest point, where the graph turns back up.", demo: () => engine.earcon("min") },
  { sound: "High knock", meaning: "A highest point, where the graph turns back down.", demo: () => engine.earcon("max") },
  { sound: "Click", meaning: "The graph meets the y-axis, where x is 0.", demo: () => engine.earcon("yint") },
  { sound: "Hiss", meaning: "A break, where the graph has no value.", demo: () => engine.earcon("gap") },
];

export function SoundKey() {
  return (
    <ul className="grid gap-x-8 gap-y-1 sm:grid-cols-2">
      {KEY_ROWS.map((r) => (
        <li key={r.sound} className="flex items-start gap-3 py-2">
          <button type="button" className="btn min-h-10 shrink-0 px-3 py-1" onClick={r.demo}>
            <PlayIcon className="h-4 w-4" />
            <span className="sr-only">Hear the</span> {r.sound}
          </button>
          <span className="pt-1.5 text-chalk-dim">{r.meaning}</span>
        </li>
      ))}
    </ul>
  );
}
