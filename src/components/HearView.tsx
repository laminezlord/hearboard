"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { analyze, autoRange } from "@/lib/analyze";
import { parse } from "@/lib/math";
import { interpret, VOICE_HELP } from "@/lib/commands";
import { engine, renderWav, SPEED_SECONDS, type Speed } from "@/lib/sound";
import { getSettings, setSettings } from "@/lib/settings";
import { announce, canListen, listen } from "@/lib/speech";
import Board from "./Board";
import { LandmarkList, PlayButton, SoundKey } from "./Controls";
import { MicIcon, WaveIcon } from "./Icons";
import { usePlayer } from "./usePlayer";

const DEFAULT_EQ = "x^2 - 4";
const EXAMPLES = [
  { eq: "x^2 - 4", label: "x² − 4" },
  { eq: "2x + 1", label: "2x + 1" },
  { eq: "-x^2 + 4", label: "−x² + 4" },
  { eq: "x^3 - 3x", label: "x³ − 3x" },
  { eq: "sin(x)", label: "sin x" },
  { eq: "1/x", label: "1/x" },
];

function subscribeLocation(cb: () => void) {
  window.addEventListener("popstate", cb);
  return () => window.removeEventListener("popstate", cb);
}

function useSearch(): string {
  return useSyncExternalStore(
    subscribeLocation,
    () => window.location.search,
    () => "",
  );
}

export default function HearView() {
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const set = useMemo(
    () =>
      (params.get("set") ?? "")
        .split("|")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 20),
    [params],
  );
  const setTitle = params.get("title")?.slice(0, 80) ?? "";
  const [setIndex, setSetIndex] = useState(0);
  const [override, setOverride] = useState<string | null>(null);
  const eq = override ?? set[setIndex] ?? params.get("f") ?? DEFAULT_EQ;

  const [zoom, setZoom] = useState<{ eq: string; k: number }>({ eq, k: 1 });
  const k = zoom.eq === eq ? zoom.k : 1;

  // Teachers can fix the view in a link: ?x=-4,4&y=-8,14
  const range = (name: string): [number, number] | undefined => {
    const v = (params.get(name) ?? "").split(",").map(Number);
    return v.length === 2 && v.every(Number.isFinite) && v[0] < v[1] ? [v[0], v[1]] : undefined;
  };
  const fixedX = override === null ? range("x") : undefined;
  const fixedY = override === null ? range("y") : undefined;

  const parsed = useMemo(() => parse(eq), [eq]);
  const curve = useMemo(() => {
    if (!parsed.ok) return null;
    if (fixedX && k === 1) return analyze(parsed.fn, parsed.node, fixedX, fixedY);
    const [a, b] = fixedX ?? autoRange(parsed.fn, parsed.node);
    const mid = (a + b) / 2;
    const half = ((b - a) / 2) * k;
    return analyze(parsed.fn, parsed.node, [mid - half, mid + half]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, k, fixedX?.[0], fixedX?.[1], fixedY?.[0], fixedY?.[1]]);

  const good = parsed.ok ? parsed : null;
  const player = usePlayer(curve, good?.fn ?? null, good?.spoken ?? "", { shortcuts: true, explorerId: "board" });

  // Play right after a new equation is ready.
  const pendingPlay = useRef(false);
  useEffect(() => {
    if (pendingPlay.current && curve) {
      pendingPlay.current = false;
      void player.play();
    }
  }, [curve, player]);

  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [busyWav, setBusyWav] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const applyEquation = (input: string, playNow = true) => {
    const p = parse(input);
    if (!p.ok) {
      setError(p.error);
      void announce(p.error);
      return false;
    }
    setError(null);
    void engine.context; // Unlock audio inside the click.
    if (input === eq) {
      if (playNow) void player.play();
      return true;
    }
    pendingPlay.current = playNow;
    setOverride(input);
    return true;
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const v = inputRef.current?.value ?? "";
    // After a good equation, move to the board so the arrow keys explore it straight away.
    if (applyEquation(v)) document.querySelector<HTMLElement>('#board [role="slider"]')?.focus({ preventScroll: true });
  };

  const changeSpeed = (dir: 1 | -1) => {
    const order: Speed[] = ["slow", "normal", "fast"];
    const i = order.indexOf(getSettings().speed);
    const next = order[Math.min(2, Math.max(0, i + dir))];
    setSettings({ speed: next });
    void announce(`Speed ${next}.`);
  };

  const zoomBy = (f: number) => {
    const nk = Math.min(8, Math.max(0.25, k * f));
    setZoom({ eq, k: nk });
    void announce(f < 1 ? "Zoomed in." : "Zoomed out.");
  };

  const onVoice = async () => {
    if (!canListen()) {
      void announce("Voice input needs Chrome, Edge or Safari. You can type the equation instead.");
      return;
    }
    void engine.context;
    engine.earcon("edge");
    setListening(true);
    try {
      const heard = await listen();
      if (!heard.length) {
        void announce("I didn't hear anything. Press the button and try again.");
        return;
      }
      const cmd = interpret(heard);
      if (!cmd) {
        void announce(`I heard "${heard[0]}", but couldn't turn it into a graph. ${VOICE_HELP}`);
        return;
      }
      switch (cmd.type) {
        case "equation":
          if (inputRef.current) inputRef.current.value = cmd.input;
          applyEquation(cmd.input);
          break;
        case "play":
          void player.play();
          break;
        case "stop":
          player.stop();
          break;
        case "describe":
          player.describe();
          break;
        case "roots":
          player.jump(["root"], "zero crossings");
          break;
        case "turning":
          player.jump(["min", "max"], "turning points");
          break;
        case "yint":
          player.jump(["yint"], "y-axis crossing");
          break;
        case "slower":
          changeSpeed(-1);
          break;
        case "faster":
          changeSpeed(1);
          break;
        case "zoom-in":
          zoomBy(0.5);
          break;
        case "zoom-out":
          zoomBy(2);
          break;
        case "explore":
          document.querySelector<HTMLElement>('#board [role="slider"]')?.focus();
          break;
        case "help":
          void announce(VOICE_HELP);
          break;
      }
    } catch (err) {
      const m = err instanceof Error ? err.message : "";
      void announce(
        m === "not-allowed" || m === "service-not-allowed"
          ? "The microphone is blocked. Allow it in your browser, or type the equation."
          : m === "no-speech"
            ? "I didn't hear anything. Press the button and try again."
            : "Voice input stopped. Try again, or type the equation.",
      );
    } finally {
      setListening(false);
    }
  };

  const copyLink = async () => {
    if (!good) return;
    const url = `${window.location.origin}/?f=${encodeURIComponent(good.expr)}`;
    try {
      await navigator.clipboard.writeText(url);
      void announce("Link copied. Send it to a student and the graph opens ready to play.");
    } catch {
      void announce(`Copy this link: ${url}`, { speak: false });
    }
  };

  const saveSound = async () => {
    if (!curve || !good) return;
    setBusyWav(true);
    try {
      const s = getSettings();
      const blob = await renderWav(curve, { duration: SPEED_SECONDS[s.speed], ticks: s.ticks });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `hearboard-${good.expr.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "") || "graph"}.wav`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      void announce("Sound saved as a WAV file. You can send it on WhatsApp.");
    } finally {
      setBusyWav(false);
    }
  };

  const goSet = (i: number) => {
    setOverride(null);
    setSetIndex(i);
    pendingPlay.current = true;
    if (inputRef.current) inputRef.current.value = set[i] ?? "";
  };

  const view = curve?.view;

  return (
    <>
      <section className="mx-auto grid max-w-6xl gap-x-10 gap-y-6 px-5 pt-8 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:pt-12">
        <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-1">
          <div>
            <h1 className="text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.02em] sm:text-[3.3rem]">
              Close your eyes.
              <br />
              <span className="only-keys">
                Press <span className="keycap">Space</span>.
              </span>
              <span className="only-touch">Tap play.</span>
            </h1>
            <p className="mt-4 max-w-[34ch] text-lg text-chalk-dim">
              Hearboard turns a maths graph into sound, so students who are blind or have low vision can learn graphs by ear.
            </p>
          </div>

          {/* On small screens Play sits here, so it shows without scrolling. */}
          {curve && good && <PlayButton player={player} className="w-full lg:hidden" />}

          {set.length > 0 && (
            <nav aria-label="Graphs from your teacher" className="rounded-xl border-2 border-turn/60 p-4">
              <p className="font-bold">
                {setTitle || "From your teacher"}: graph {setIndex + 1} of {set.length}
              </p>
              <div className="mt-3 flex gap-2">
                <button type="button" className="btn" disabled={setIndex === 0} onClick={() => goSet(setIndex - 1)}>
                  Previous graph
                </button>
                <button type="button" className="btn" disabled={setIndex >= set.length - 1} onClick={() => goSet(setIndex + 1)}>
                  Next graph
                </button>
              </div>
            </nav>
          )}

        </div>

        <div className="flex flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1" id="board">
          {curve && good ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <p className="text-[2rem] font-bold tracking-tight tabular-nums" aria-live="off">
                  <span className="text-chalk-dim">y = </span>
                  {good.pretty}
                </p>
                <p className="text-sm text-chalk-dim">
                  x from {view && view.xmin.toString().replace("-", "−")} to {view?.xmax}
                </p>
              </div>
              <Board
                curve={curve}
                fn={good.fn}
                name={`the graph of y equals ${good.spoken}`}
                playX={player.playX}
                cursorX={player.cursorX}
                onCursor={player.moveCursor}
                onScrub={player.scrub}
              />
              <div className="flex flex-wrap items-center gap-2">
                <PlayButton player={player} className="hidden lg:inline-flex" />
                <button type="button" className="btn" onClick={player.describe} aria-keyshortcuts="D">
                  Describe it
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => zoomBy(0.5)}>
                  Zoom in
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => zoomBy(2)}>
                  Zoom out
                </button>
              </div>
              <LandmarkList curve={curve} player={player} />
              <div className="rounded-xl bg-board-deep/60 p-4">
                <h2 className="mb-1 font-bold">What it looks like</h2>
                <p className="text-chalk-dim">{curve.description}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-quiet" onClick={copyLink}>
                  Copy a link to this graph
                </button>
                <button type="button" className="btn btn-quiet" onClick={saveSound} disabled={busyWav}>
                  {busyWav ? "Saving…" : "Save the sound"}
                </button>
              </div>
            </>
          ) : (
            <p role="alert" className="text-danger">
              {!parsed.ok && parsed.error}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-6 lg:col-start-1 lg:row-start-2">
          <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
            <label htmlFor="eq" className="text-lg font-bold">
              Type an equation
            </label>
            <div className="flex items-stretch gap-2">
              <span className="grid place-items-center whitespace-nowrap text-2xl font-bold text-chalk-dim" aria-hidden="true">
                y =
              </span>
              <input
                ref={inputRef}
                id="eq"
                name="eq"
                className="field"
                defaultValue={eq}
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                inputMode="text"
                aria-describedby="eq-help eq-error"
                aria-invalid={!!error}
              />
            </div>
            <p id="eq-help" className="text-sm text-chalk-dim">
              Use x as the letter. For example 2x + 1, x^2 − 4 or sin(x). Press Enter to hear it, then use the arrow keys to explore.
            </p>
            {error && (
              <p id="eq-error" role="alert" className="font-semibold text-danger">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="submit" className="btn btn-primary">
                <WaveIcon /> Hear it
              </button>
              <button
                type="button"
                className={`btn ${listening ? "is-listening" : ""}`}
                onClick={onVoice}
                aria-pressed={listening}
              >
                <MicIcon />
                {listening ? "Listening…" : "Say it instead"}
              </button>
            </div>
          </form>

          <div>
            <p className="mb-2 font-bold" id="ex-label">
              Or try one
            </p>
            <ul className="flex flex-wrap gap-2" aria-labelledby="ex-label">
              {EXAMPLES.map((x) => (
                <li key={x.eq}>
                  <button
                    type="button"
                    className="btn min-h-10 border-white/25 px-3 py-1 text-lg tabular-nums"
                    onClick={() => {
                      if (inputRef.current) inputRef.current.value = x.eq;
                      applyEquation(x.eq);
                    }}
                  >
                    <span className="sr-only">Hear y equals </span>
                    {x.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

      </section>

      <section className="mx-auto mt-16 max-w-6xl px-5" aria-labelledby="key-h">
        <div className="chalk-rule mb-8" />
        <div className="grid gap-10 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
          <div>
            <h2 id="key-h" className="text-3xl font-extrabold tracking-tight">
              The sound key
            </h2>
            <p className="mt-3 text-chalk-dim">Every graph uses the same few sounds. Press one to hear it.</p>
            <h3 className="mt-8 text-xl font-bold">Keys</h3>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-chalk-dim">
              <dt>
                <kbd className="k">Space</kbd>
              </dt>
              <dd>Play or stop</dd>
              <dt>
                <kbd className="k">E</kbd>
              </dt>
              <dd>Explore with the arrow keys</dd>
              <dt>
                <kbd className="k">R</kbd>
              </dt>
              <dd>Next place it crosses zero</dd>
              <dt>
                <kbd className="k">T</kbd>
              </dt>
              <dd>Next turning point</dd>
              <dt>
                <kbd className="k">Y</kbd>
              </dt>
              <dd>Where it meets the y-axis</dd>
              <dt>
                <kbd className="k">D</kbd>
              </dt>
              <dd>Describe the whole graph</dd>
            </dl>
          </div>
          <SoundKey />
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-6xl px-5" aria-labelledby="why-h">
        <div className="chalk-rule mb-8" />
        <div className="grid gap-10 lg:grid-cols-[minmax(0,25rem)_minmax(0,1fr)]">
          <h2 id="why-h" className="text-3xl font-extrabold tracking-tight">
            Why Hearboard exists
          </h2>
          <div className="max-w-[62ch] space-y-4 text-lg text-chalk-dim">
            <p>
              Maths textbooks are full of graphs, and most of them can only be seen. Tactile graphics take time and money to make, and
              they can&apos;t change during a lesson. In many schools, blind students simply skip graphs, and some skip maths exams
              altogether.
            </p>
            <p>
              Hearboard runs in any phone or laptop browser. A teacher types or says an equation, and the student hears its shape: where
              it rises and falls, where it crosses zero, and where it turns. Then they explore it point by point, at their own pace.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
