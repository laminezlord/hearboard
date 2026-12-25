"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { analyze } from "@/lib/analyze";
import { LESSONS, type Lesson } from "@/lib/lessons";
import { parse } from "@/lib/math";
import { engine } from "@/lib/sound";
import { readJSON, writeJSON } from "@/lib/settings";
import { announce } from "@/lib/speech";
import Board from "./Board";
import { PlayButton } from "./Controls";
import { usePlayer } from "./usePlayer";

const DONE_KEY = "hearboard.lessons.done";

function LessonPlayer({ lesson, onExit, onDone }: { lesson: Lesson; onExit: () => void; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const step = lesson.steps[i];
  const parsed = useMemo(() => parse(step.eq), [step.eq]);
  const curve = useMemo(() => (parsed.ok ? analyze(parsed.fn, parsed.node, step.x, step.y) : null), [parsed, step.x, step.y]);
  const player = usePlayer(curve, parsed.ok ? parsed.fn : null, parsed.ok ? parsed.spoken : "", { shortcuts: true, explorerId: "lesson-board" });
  const heading = useRef<HTMLHeadingElement>(null);

  // Read the step, then play its graph.
  const pending = useRef(true);
  useEffect(() => {
    if (!pending.current || !curve) return;
    pending.current = false;
    heading.current?.focus();
    void announce(`${step.title}. ${step.text}`).then(() => player.play({ intro: false }));
  }, [curve, player, step.text, step.title]);

  const go = (n: number) => {
    void engine.context;
    player.stop();
    pending.current = true;
    setChoice(null);
    setI(n);
  };

  const last = i === lesson.steps.length - 1;
  const answer = (k: number) => {
    if (!step.check) return;
    setChoice(k);
    const right = k === step.check.answer;
    engine.earcon(right ? "root" : "min");
    void announce(`${right ? "Correct." : "Not quite."} ${step.check.why}`);
  };

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8">
      <button type="button" className="btn btn-quiet -ml-2 mb-4" onClick={onExit}>
        All lessons
      </button>
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          <p className="font-semibold text-chalk-dim">
            {lesson.title}: step {i + 1} of {lesson.steps.length}
          </p>
          <h1 ref={heading} tabIndex={-1} className="text-[2.2rem] font-extrabold leading-tight tracking-tight outline-none">
            {step.title}
          </h1>
          <p className="text-lg">{step.text}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn" onClick={() => void announce(step.text)}>
              Read it again
            </button>
          </div>
          {step.check && (
            <fieldset className="mt-2 rounded-xl border-2 border-white/20 p-4">
              <legend className="px-2 text-lg font-bold">Check: {step.check.question}</legend>
              <div className="mt-2 flex flex-col gap-2">
                {step.check.options.map((o, k) => {
                  const picked = choice === k;
                  const right = k === step.check!.answer;
                  return (
                    <button
                      key={o}
                      type="button"
                      className={`btn justify-start ${choice !== null && right ? "border-good" : ""} ${picked && !right ? "border-danger" : ""}`}
                      aria-pressed={picked}
                      onClick={() => answer(k)}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
              {choice !== null && (
                <p className={`mt-3 font-semibold ${choice === step.check.answer ? "text-good" : "text-danger"}`}>
                  {choice === step.check.answer ? "Correct. " : "Not quite. "}
                  <span className="font-normal text-chalk">{step.check.why}</span>
                </p>
              )}
            </fieldset>
          )}
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn" disabled={i === 0} onClick={() => go(i - 1)}>
              Previous step
            </button>
            {last ? (
              <button type="button" className="btn btn-primary" onClick={onDone}>
                Finish lesson
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => go(i + 1)}>
                Next step
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-4" id="lesson-board">
          {curve && parsed.ok && (
            <>
              <p className="text-[2rem] font-bold tracking-tight tabular-nums">
                <span className="text-chalk-dim">y = </span>
                {parsed.pretty}
              </p>
              <Board
                curve={curve}
                fn={parsed.fn}
                name={`the graph of y equals ${parsed.spoken}`}
                playX={player.playX}
                cursorX={player.cursorX}
                onCursor={player.moveCursor}
                onScrub={player.scrub}
                compact
              />
              <div className="flex flex-wrap gap-2">
                <PlayButton player={player} label="Play again" />
                <button type="button" className="btn" onClick={player.describe}>
                  Describe it
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LessonsView() {
  const [open, setOpen] = useState<Lesson | null>(null);
  const [done, setDone] = useState<string[]>([]);
  const loaded = useRef(false);
  const listRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    const saved = readJSON<string[]>(DONE_KEY, []);
    if (saved.length) queueMicrotask(() => setDone(saved));
  }, []);

  if (open)
    return (
      <LessonPlayer
        key={open.slug}
        lesson={open}
        onExit={() => {
          setOpen(null);
          queueMicrotask(() => listRef.current?.focus());
        }}
        onDone={() => {
          const next = Array.from(new Set([...done, open.slug]));
          setDone(next);
          writeJSON(DONE_KEY, next);
          void announce(`Lesson finished: ${open.title}. Well done.`);
          setOpen(null);
          queueMicrotask(() => listRef.current?.focus());
        }}
      />
    );

  return (
    <div className="mx-auto max-w-6xl px-5 pt-8 lg:pt-12">
      <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
        <div>
          <h1 ref={listRef} tabIndex={-1} className="text-[2.6rem] font-extrabold leading-tight tracking-tight outline-none">
            Lessons
          </h1>
          <p className="mt-3 text-lg text-chalk-dim">
            Short lessons that follow the secondary school syllabus. Each step reads itself out, then plays its graph.
          </p>
        </div>
        <ol className="flex flex-col gap-3">
          {LESSONS.map((l, n) => (
            <li key={l.slug}>
              <button
                type="button"
                className="group flex w-full items-start gap-4 rounded-2xl border-2 border-white/15 bg-board-deep/50 p-5 text-left hover:border-chalk/60"
                onClick={() => {
                  void engine.context;
                  setOpen(l);
                }}
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full border-2 border-chalk text-lg font-extrabold" aria-hidden="true">
                  {n + 1}
                </span>
                <span className="flex-1">
                  <span className="block text-xl font-bold">
                    {l.title}
                    {done.includes(l.slug) && <span className="ml-2 text-base font-semibold text-good">Done</span>}
                  </span>
                  <span className="mt-1 block text-chalk-dim">{l.summary}</span>
                  <span className="mt-1 block text-sm text-chalk-dim">
                    {l.steps.length} steps, about {l.minutes} minutes
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
