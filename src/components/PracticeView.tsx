"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyze } from "@/lib/analyze";
import { parse } from "@/lib/math";
import { nextQuestion, type Level, type Question } from "@/lib/quiz";
import { engine } from "@/lib/sound";
import { readJSON, writeJSON } from "@/lib/settings";
import { announce } from "@/lib/speech";
import Board from "./Board";
import { PlayIcon } from "./Icons";
import { usePlayer } from "./usePlayer";

const BEST_KEY = "hearboard.practice.best";
const LEVELS: { id: Level; label: string; hint: string }[] = [
  { id: "lines", label: "Lines", hint: "Up, down, steep or gentle" },
  { id: "curves", label: "Curves", hint: "Parabolas and counting roots" },
  { id: "mixed", label: "Mixed", hint: "A bit of everything" },
];

export default function PracticeView() {
  const [level, setLevel] = useState<Level>("lines");
  const [q, setQ] = useState<Question | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0, streak: 0 });
  const [best, setBest] = useState(0);
  const promptRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const b = readJSON<number>(BEST_KEY, 0);
    if (b) queueMicrotask(() => setBest(b));
  }, []);

  const parsed = useMemo(() => (q ? parse(q.eq) : null), [q]);
  const curve = useMemo(() => (q && parsed?.ok ? analyze(parsed.fn, parsed.node, q.x, q.y) : null), [q, parsed]);
  const good = parsed?.ok ? parsed : null;
  const player = usePlayer(curve, good?.fn ?? null, "the mystery graph");

  const pending = useRef(false);
  useEffect(() => {
    if (!pending.current || !curve || !q) return;
    pending.current = false;
    promptRef.current?.focus();
    void player.play({ intro: q.prompt });
  }, [curve, player, q]);

  const start = (lv: Level = level) => {
    void engine.context;
    player.stop();
    pending.current = true;
    setPicked(null);
    setQ(nextQuestion(lv));
  };

  const answer = (k: number) => {
    if (!q || picked !== null) return;
    setPicked(k);
    const right = k === q.answer;
    const streak = right ? score.streak + 1 : 0;
    setScore({ right: score.right + (right ? 1 : 0), total: score.total + 1, streak });
    if (streak > best) {
      setBest(streak);
      writeJSON(BEST_KEY, streak);
    }
    engine.earcon(right ? "root" : "min");
    void announce(`${right ? "Correct!" : `Not this time. The answer was ${q.options[q.answer]}.`} ${q.explain}${right && streak >= 3 ? ` That's ${streak} in a row.` : ""}`);
  };

  // Number keys answer, N goes to the next question, P replays.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!q || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= q.options.length && picked === null) {
        e.preventDefault();
        answer(n - 1);
      } else if (e.key.toLowerCase() === "n" && picked !== null) start();
      else if (e.key.toLowerCase() === "p" || (e.key === " " && t.tagName !== "BUTTON")) {
        e.preventDefault();
        void player.play({ intro: false });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8 lg:pt-12">
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-5">
          <div>
            <h1 className="text-[2.6rem] font-extrabold leading-tight tracking-tight">Ear practice</h1>
            <p className="mt-3 text-lg text-chalk-dim">Hear a mystery graph and work out what it is. The picture stays hidden until you answer.</p>
          </div>
          <fieldset>
            <legend className="mb-2 font-bold">Choose a level</legend>
            <div className="flex flex-wrap gap-2">
              {LEVELS.map((l) => (
                <button
                  key={l.id}
                  type="button"
                  className="btn flex-col items-start"
                  aria-pressed={level === l.id}
                  onClick={() => {
                    setLevel(l.id);
                    if (q) start(l.id);
                  }}
                >
                  {l.label}
                  <span className="text-sm font-normal opacity-80">{l.hint}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <p className="text-lg" aria-live="off">
            Score <strong>{score.right}</strong> of {score.total}. Streak <strong>{score.streak}</strong>. Best streak <strong>{best}</strong>.
          </p>
          {!q && (
            <button type="button" className="btn btn-primary min-h-14 self-start px-6 text-xl" onClick={() => start()}>
              <PlayIcon className="h-6 w-6" /> Start practice
            </button>
          )}
          <p className="text-sm text-chalk-dim">
            Keys: <kbd className="k">1</kbd> to <kbd className="k">4</kbd> answer, <kbd className="k">P</kbd> plays again, <kbd className="k">N</kbd> next
            question.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          {q && curve && good ? (
            <>
              <h2 ref={promptRef} tabIndex={-1} className="text-2xl font-bold outline-none">
                {q.prompt}
              </h2>
              <Board
                curve={curve}
                fn={good.fn}
                name="the mystery graph"
                playX={player.playX}
                cursorX={player.cursorX}
                onCursor={player.moveCursor}
                onScrub={player.scrub}
                covered={picked === null}
                compact
              />
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn" onClick={() => void player.play({ intro: false })}>
                  <PlayIcon /> Play again
                </button>
              </div>
              <div role="group" aria-label="Answers" className="grid gap-2 sm:grid-cols-2">
                {q.options.map((o, k) => {
                  const isRight = k === q.answer;
                  const state = picked === null ? "" : isRight ? "border-good bg-good/10" : picked === k ? "border-danger bg-danger/10" : "opacity-60";
                  return (
                    <button key={o + k} type="button" className={`btn min-h-14 justify-start text-left text-xl tabular-nums ${state}`} disabled={picked !== null && !isRight && picked !== k} onClick={() => answer(k)}>
                      <span className="font-sans text-base font-bold text-chalk-dim">{k + 1}</span> {o}
                    </button>
                  );
                })}
              </div>
              {picked !== null && (
                <div className="flex flex-col gap-3 rounded-xl bg-board-deep/60 p-4">
                  <p className={`text-xl font-bold ${picked === q.answer ? "text-good" : "text-danger"}`}>{picked === q.answer ? "Correct!" : "Not this time."}</p>
                  <p>{q.explain}</p>
                  <button type="button" className="btn btn-primary self-start" onClick={() => start()}>
                    Next question
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="board-frame grid aspect-[16/10] place-items-center p-8 text-center">
              <p className="max-w-sm text-xl text-chalk-dim">Put your headphones on, choose a level, and press Start practice.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
