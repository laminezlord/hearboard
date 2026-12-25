"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { Curve, Landmark } from "@/lib/analyze";
import { formatNum, sayNum, type Fn } from "@/lib/math";

type Props = {
  curve: Curve;
  fn: Fn;
  /** The x the sound is at while playing, or null. */
  playX: number | null;
  /** The x the explorer is at, or null. */
  cursorX: number | null;
  onCursor: (x: number, via: "key" | "pointer") => void;
  onScrub: (x: number | null) => void;
  onKeyCommand?: (e: KeyboardEvent<HTMLDivElement>) => boolean;
  name: string;
  covered?: boolean;
  compact?: boolean;
};

const PAD = { l: 44, r: 18, t: 18, b: 34 };

function step(span: number) {
  if (span <= 8) return 1;
  if (span <= 24) return 2;
  if (span <= 60) return 5;
  if (span <= 150) return 10;
  if (span <= 400) return 50;
  return 100;
}

export function landmarkAt(curve: Curve, x: number, tol: number): Landmark | undefined {
  return curve.landmarks.find((l) => Math.abs(l.x - x) <= tol);
}

export function describePoint(curve: Curve, fn: Fn, x: number): string {
  const y = fn(x);
  const tol = (curve.view.xmax - curve.view.xmin) / 80;
  const l = landmarkAt(curve, x, tol);
  const where = Number.isFinite(y) ? `x ${sayNum(x)}, y ${sayNum(y)}` : `x ${sayNum(x)}, no value here`;
  const extra =
    l?.kind === "root"
      ? ". Crosses zero."
      : l?.kind === "min"
        ? ". Lowest point."
        : l?.kind === "max"
          ? ". Highest point."
          : l?.kind === "yint"
            ? ". On the y axis."
            : l?.kind === "gap"
              ? ". A break."
              : "";
  return where + extra;
}

export default function Board({ curve, fn, playX, cursorX, onCursor, onScrub, onKeyCommand, name, covered, compact }: Props) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  const [dragging, setDragging] = useState(false);
  const filterId = useId().replace(/:/g, "");
  const helpId = useId();

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const r = entry.contentRect;
      if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { view, xs, ys, landmarks } = curve;
  const W = size.w;
  const H = size.h;
  const iw = W - PAD.l - PAD.r;
  const ih = H - PAD.t - PAD.b;
  const sx = (x: number) => PAD.l + ((x - view.xmin) / (view.xmax - view.xmin)) * iw;
  const sy = (y: number) => PAD.t + (1 - (y - view.ymin) / (view.ymax - view.ymin)) * ih;
  const span = view.ymax - view.ymin;

  // Curve path, broken at gaps and jumps, clipped to the board.
  let d = "";
  let pen = false;
  for (let i = 0; i < xs.length; i++) {
    const y = ys[i];
    const prev = i > 0 ? ys[i - 1] : NaN;
    const ok = Number.isFinite(y) && y > view.ymin - span && y < view.ymax + span;
    const jump = Number.isFinite(prev) && Number.isFinite(y) && Math.abs(y - prev) > span * 0.8 && Math.sign(y) !== Math.sign(prev);
    if (!ok || jump) {
      pen = false;
      if (!ok) continue;
    }
    const px = sx(xs[i]).toFixed(1);
    const py = sy(Math.max(view.ymin - span * 0.5, Math.min(view.ymax + span * 0.5, y))).toFixed(1);
    d += `${pen ? "L" : "M"}${px} ${py}`;
    pen = true;
  }

  const xStep = step(view.xmax - view.xmin);
  const yStep = step(span);
  const xTicks: number[] = [];
  for (let x = Math.ceil(view.xmin / xStep) * xStep; x <= view.xmax + 1e-9; x += xStep) xTicks.push(Math.round(x * 1000) / 1000);
  const yTicks: number[] = [];
  for (let y = Math.ceil(view.ymin / yStep) * yStep; y <= view.ymax + 1e-9; y += yStep) yTicks.push(Math.round(y * 1000) / 1000);

  const zeroY = view.ymin <= 0 && view.ymax >= 0 ? sy(0) : null;
  const zeroX = view.xmin <= 0 && view.xmax >= 0 ? sx(0) : null;

  const point = (x: number | null) => {
    if (x === null) return null;
    const y = fn(x);
    return { x, y, px: sx(x), py: Number.isFinite(y) ? sy(Math.max(view.ymin, Math.min(view.ymax, y))) : null };
  };
  const play = point(playX);
  const cur = point(cursorX);

  // Explorer: step size about 1/40 of the width, snapping to landmarks.
  const raw = (view.xmax - view.xmin) / 40;
  const stepX = [0.05, 0.1, 0.2, 0.25, 0.5, 1, 2, 5].find((v) => v >= raw * 0.8) ?? 5;
  const nextX = (from: number, dir: 1 | -1, big: boolean) => {
    const target = Math.min(view.xmax, Math.max(view.xmin, from + dir * stepX * (big ? 5 : 1)));
    // Stop at a landmark if we would step over it.
    const passed = landmarks
      .filter((l) => (dir > 0 ? l.x > from + 1e-9 && l.x < target - 1e-9 : l.x < from - 1e-9 && l.x > target + 1e-9))
      .sort((a, b) => (dir > 0 ? a.x - b.x : b.x - a.x));
    if (passed.length) return passed[0].x;
    const snapped = Math.round(target / stepX) * stepX;
    return Math.abs(snapped - from) < 1e-9 ? target : Math.round(snapped * 1000) / 1000;
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (onKeyCommand?.(e)) return;
    const from = cursorX ?? view.xmin;
    let to: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") to = cursorX === null ? view.xmin : nextX(from, 1, e.shiftKey);
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") to = cursorX === null ? view.xmax : nextX(from, -1, e.shiftKey);
    if (e.key === "PageUp") to = nextX(from, 1, true);
    if (e.key === "PageDown") to = nextX(from, -1, true);
    if (e.key === "Home") to = view.xmin;
    if (e.key === "End") to = view.xmax;
    if (to !== null) {
      e.preventDefault();
      onCursor(to, "key");
    }
  };

  const xFromPointer = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    return Math.min(view.xmax, Math.max(view.xmin, view.xmin + ((px - PAD.l) / iw) * (view.xmax - view.xmin)));
  };

  const valueText = cursorX === null ? "Not started. Press the right arrow to start at the left edge." : describePoint(curve, fn, cursorX);

  return (
    <div
      className={`board-frame relative w-full p-2 ${compact ? "aspect-[16/10]" : "aspect-square sm:aspect-[16/10] lg:min-h-64 lg:max-h-[calc(100svh-16.5rem)]"}`}
      data-view={`${view.xmin},${view.xmax},${view.ymin},${view.ymax}`}
    >
      <div ref={wrap} className="relative h-full w-full">
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" aria-hidden="true">
          <defs>
            <filter id={`chalk-${filterId}`} x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" />
              <feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" />
            </filter>
            <clipPath id={`clip-${filterId}`}>
              <rect x={PAD.l} y={PAD.t} width={iw} height={ih} />
            </clipPath>
          </defs>
          <rect x="0" y="0" width={W} height={H} rx="12" fill="var(--board)" />
          {/* Grid */}
          <g stroke="var(--grid)" strokeWidth="1">
            {xTicks.map((x) => (
              <line key={`gx${x}`} x1={sx(x)} x2={sx(x)} y1={PAD.t} y2={PAD.t + ih} />
            ))}
            {yTicks.map((y) => (
              <line key={`gy${y}`} y1={sy(y)} y2={sy(y)} x1={PAD.l} x2={PAD.l + iw} />
            ))}
          </g>
          {/* Axes */}
          <g stroke="var(--chalk)" strokeWidth="2" opacity="0.85" filter={`url(#chalk-${filterId})`}>
            {zeroY !== null && <line x1={PAD.l} x2={PAD.l + iw} y1={zeroY} y2={zeroY} />}
            {zeroX !== null && <line x1={zeroX} x2={zeroX} y1={PAD.t} y2={PAD.t + ih} />}
          </g>
          {/* Tick labels */}
          <g fill="var(--chalk-dim)" fontSize="13" fontFamily="var(--font-mono)">
            {xTicks.map((x) => (
              <text key={`tx${x}`} x={sx(x)} y={H - 10} textAnchor="middle">
                {formatNum(x)}
              </text>
            ))}
            {yTicks.map((y) => (
              <text key={`ty${y}`} x={PAD.l - 8} y={sy(y) + 4} textAnchor="end">
                {formatNum(y)}
              </text>
            ))}
          </g>
          {!covered && (
            <g clipPath={`url(#clip-${filterId})`}>
              {/* Breaks */}
              {landmarks
                .filter((l) => l.kind === "gap")
                .map((l) => (
                  <line key={`g${l.x}`} x1={sx(l.x)} x2={sx(l.x)} y1={PAD.t} y2={PAD.t + ih} stroke="var(--root)" strokeDasharray="6 8" strokeWidth="1.5" opacity="0.7" />
                ))}
              <path d={d} fill="none" stroke="var(--curve)" strokeWidth={compact ? 4.5 : 5.5} strokeLinecap="round" strokeLinejoin="round" filter={`url(#chalk-${filterId})`} />
              {/* Landmarks */}
              {[...landmarks].sort((a, b) => (a.kind === "yint" ? -1 : b.kind === "yint" ? 1 : 0)).map((l) => {
                if (l.kind === "gap") return null;
                const x = sx(l.x);
                const y = sy(l.y);
                if (l.kind === "root")
                  return <circle key={`r${l.x}`} cx={x} cy={y} r="7.5" fill="var(--root)" stroke="var(--board)" strokeWidth="3" />;
                if (l.kind === "min" || l.kind === "max")
                  return (
                    <rect key={`t${l.x}`} x={x - 7} y={y - 7} width="14" height="14" transform={`rotate(45 ${x} ${y})`} fill="var(--turn)" stroke="var(--board)" strokeWidth="3" />
                  );
                return <circle key={`y${l.x}`} cx={x} cy={y} r="6" fill="var(--board)" stroke="var(--chalk)" strokeWidth="2.5" />;
              })}
            </g>
          )}
          {/* Explorer cursor */}
          {cur && (
            <g>
              <line x1={cur.px} x2={cur.px} y1={PAD.t} y2={PAD.t + ih} stroke="var(--chalk)" strokeDasharray="3 6" strokeWidth="2" />
              {!covered && cur.py !== null && (
                <>
                  <circle cx={cur.px} cy={cur.py} r="10" fill="none" stroke="var(--chalk)" strokeWidth="3" />
                  <g transform={`translate(${Math.min(W - 120, Math.max(PAD.l + 4, cur.px + 12))} ${Math.max(PAD.t + 26, cur.py - 16)})`}>
                    <rect x="-6" y="-20" width="112" height="28" rx="8" fill="var(--board-deep)" stroke="var(--chalk-dim)" />
                    <text x="50" y="-1" textAnchor="middle" fill="var(--chalk)" fontSize="14" fontFamily="var(--font-mono)">
                      ({formatNum(cur.x)}, {formatNum(cur.y)})
                    </text>
                  </g>
                </>
              )}
            </g>
          )}
          {/* Playhead */}
          {play && (
            <g>
              <line x1={play.px} x2={play.px} y1={PAD.t} y2={PAD.t + ih} stroke="var(--curve)" strokeWidth="2" opacity="0.35" />
              {!covered && play.py !== null && (
                <>
                  <circle cx={play.px} cy={play.py} r="8" fill="none" stroke="var(--curve)" strokeWidth="2" className="sound-ring" />
                  <circle cx={play.px} cy={play.py} r="8" fill="none" stroke="var(--curve)" strokeWidth="2" className="sound-ring delay" />
                  <circle cx={play.px} cy={play.py} r="8" fill="var(--curve)" stroke="var(--board)" strokeWidth="3" />
                </>
              )}
            </g>
          )}
        </svg>
        {covered && (
          <div className="absolute inset-0 grid place-items-center rounded-xl text-center" aria-hidden="true">
            <div className="rounded-2xl bg-board-deep/80 px-6 py-4">
              <p className="text-2xl font-extrabold">Listen first</p>
              <p className="text-chalk-dim">The graph appears after you answer.</p>
            </div>
          </div>
        )}
        {/* The part you can focus and explore with keys, mouse or finger. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Explore ${name} by ear`}
          aria-describedby={helpId}
          aria-valuemin={view.xmin}
          aria-valuemax={view.xmax}
          aria-valuenow={cursorX ?? view.xmin}
          aria-valuetext={valueText}
          aria-orientation="horizontal"
          className={`absolute inset-0 cursor-crosshair touch-none rounded-xl ${dragging ? "ring-2 ring-chalk/40" : ""}`}
          onKeyDown={onKey}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setDragging(true);
            const x = xFromPointer(e);
            onScrub(x);
            onCursor(x, "pointer");
          }}
          onPointerMove={(e) => {
            if (!dragging) return;
            const x = xFromPointer(e);
            onScrub(x);
            onCursor(x, "pointer");
          }}
          onPointerUp={() => {
            setDragging(false);
            onScrub(null);
          }}
          onPointerCancel={() => {
            setDragging(false);
            onScrub(null);
          }}
        />
        <p id={helpId} className="sr-only">
          Left and right arrows move along x. Hold Shift for bigger steps. The cursor stops at each landmark. Space plays the whole graph.
        </p>
      </div>
    </div>
  );
}
