"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Curve, LandmarkKind } from "@/lib/analyze";
import type { Fn } from "@/lib/math";
import { engine, SPEED_SECONDS } from "@/lib/sound";
import { getSettings } from "@/lib/settings";
import { announce, stopSpeaking } from "@/lib/speech";
import { describePoint, landmarkAt } from "./Board";

export type Player = ReturnType<typeof usePlayer>;

function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function isControl(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  return tag === "BUTTON" || tag === "A" || tag === "SUMMARY";
}

export function usePlayer(curve: Curve | null, fn: Fn | null, spoken: string, opts: { shortcuts?: boolean; explorerId?: string } = {}) {
  const [playX, setPlayX] = useState<number | null>(null);
  const [cursorX, setCursorX] = useState<number | null>(null);
  const raf = useRef(0);
  const token = useRef(0);
  const lastMark = useRef<string | null>(null);

  // A new graph clears the explorer and stops the sound.
  const [seen, setSeen] = useState<Curve | null>(curve);
  if (seen !== curve) {
    setSeen(curve);
    setCursorX(null);
    setPlayX(null);
  }
  useEffect(() => {
    return () => {
      token.current++;
      cancelAnimationFrame(raf.current);
      engine?.stop();
    };
  }, [curve]);

  const stop = useCallback(() => {
    token.current++;
    cancelAnimationFrame(raf.current);
    engine.stop();
    setPlayX(null);
  }, []);

  const play = useCallback(
    async (o: { intro?: string | false; onEnd?: () => void } = {}) => {
      if (!curve) return;
      void engine.context; // Unlock audio while we're still inside the click or key press.
      const my = ++token.current;
      cancelAnimationFrame(raf.current);
      engine.stop();
      const intro = o.intro === undefined ? `Playing ${spoken}.` : o.intro;
      if (intro) await announce(intro);
      if (my !== token.current) return;
      const s = getSettings();
      const { start, duration } = engine.play(curve, { duration: SPEED_SECONDS[s.speed], ticks: s.ticks });
      const { xmin, xmax } = curve.view;
      const tick = () => {
        if (my !== token.current) return;
        const t = (engine.now() - start) / duration;
        if (t >= 1) {
          setPlayX(null);
          o.onEnd?.();
          return;
        }
        setPlayX(xmin + Math.max(0, t) * (xmax - xmin));
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    },
    [curve, spoken],
  );

  const toggle = useCallback(() => {
    if (playX !== null) {
      stop();
      void announce("Stopped.", { speak: false });
    } else void play();
  }, [play, playX, stop]);

  const moveCursor = useCallback(
    (x: number, via: "key" | "pointer") => {
      if (!curve || !fn) return;
      setCursorX(x);
      const tol = (curve.view.xmax - curve.view.xmin) / 80;
      const mark = landmarkAt(curve, x, via === "key" ? 1e-9 + tol / 4 : tol);
      if (via === "key") {
        token.current++;
        cancelAnimationFrame(raf.current);
        setPlayX(null);
        engine.blip(x, fn(x), curve.view, mark?.kind ?? null);
        void announce(describePoint(curve, fn, x));
      } else if (mark) {
        const id = `${mark.kind}${mark.x}`;
        if (lastMark.current !== id) {
          lastMark.current = id;
          engine.earcon(mark.kind, x, curve.view);
          void announce(mark.label, { speak: false });
        }
      } else lastMark.current = null;
    },
    [curve, fn],
  );

  const scrub = useCallback(
    (x: number | null) => {
      if (!curve || !fn) return;
      if (x === null) {
        engine.scrubEnd();
        lastMark.current = null;
        return;
      }
      token.current++;
      cancelAnimationFrame(raf.current);
      setPlayX(null);
      engine.scrub(x, fn(x), curve.view);
    },
    [curve, fn],
  );

  const jump = useCallback(
    (kinds: LandmarkKind[], label: string) => {
      if (!curve || !fn) return;
      const list = curve.landmarks.filter((l) => kinds.includes(l.kind));
      if (!list.length) {
        void announce(`No ${label} on this graph.`);
        return;
      }
      const from = cursorX ?? -Infinity;
      const next = list.find((l) => l.x > from + 1e-9) ?? list[0];
      token.current++;
      cancelAnimationFrame(raf.current);
      setPlayX(null);
      setCursorX(next.x);
      engine.blip(next.x, fn(next.x), curve.view, next.kind);
      void announce(next.spoken);
    },
    [curve, cursorX, fn],
  );

  const goTo = useCallback(
    (x: number, text: string, kind?: LandmarkKind) => {
      if (!curve || !fn) return;
      token.current++;
      cancelAnimationFrame(raf.current);
      setPlayX(null);
      setCursorX(x);
      engine.blip(x, fn(x), curve.view, kind ?? null);
      void announce(text);
    },
    [curve, fn],
  );

  const describe = useCallback(() => {
    if (!curve) return;
    stop();
    void announce(curve.description);
  }, [curve, stop]);

  useEffect(() => {
    if (!opts.shortcuts) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTyping(e.target)) return;
      const k = e.key.toLowerCase();
      if (k === " " || k === "spacebar") {
        if (isControl(e.target)) return;
        e.preventDefault();
        toggle();
      } else if (k === "escape") {
        stop();
        stopSpeaking();
      } else if (k === "d") describe();
      else if (k === "r") jump(["root"], "zero crossings");
      else if (k === "t") jump(["min", "max"], "turning points");
      else if (k === "y") jump(["yint"], "y-axis crossing");
      else if (k === "e" && opts.explorerId) {
        const el = document.querySelector<HTMLElement>(`#${CSS.escape(opts.explorerId)} [role="slider"]`);
        el?.focus();
        void announce("Explorer. Use left and right arrows.", { speak: true });
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [describe, jump, opts.explorerId, opts.shortcuts, stop, toggle]);

  return { playX, cursorX, play, stop, toggle, moveCursor, scrub, jump, goTo, describe, playing: playX !== null };
}
