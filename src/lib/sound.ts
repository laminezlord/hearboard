import type { Curve, LandmarkKind, View } from "./analyze";

/**
 * How Hearboard turns a graph into sound.
 * - Pitch follows y: low on the board sounds low, high sounds high (220 to 880 Hz).
 * - Left and right follow x: the sound moves from your left ear to your right ear.
 * - Above zero is a smooth tone. Below zero is a buzzier tone.
 * - A bell rings where the graph crosses zero. A wood block knocks at turning points.
 *   A click marks the y-axis.
 */

export const LOW_HZ = 220;
export const HIGH_HZ = 880;

export type Speed = "slow" | "normal" | "fast";
export const SPEED_SECONDS: Record<Speed, number> = { slow: 7, normal: 4.5, fast: 2.5 };

type AnyCtx = BaseAudioContext;

export function yToHz(y: number, view: View): number {
  const t = Math.min(1, Math.max(0, (y - view.ymin) / (view.ymax - view.ymin)));
  return LOW_HZ * Math.pow(2, 2 * t);
}

function xToPan(x: number, view: View): number {
  return Math.min(1, Math.max(-1, ((x - view.xmin) / (view.xmax - view.xmin)) * 2 - 1)) * 0.9;
}

let noiseBuffer: AudioBuffer | null = null;
function noise(ctx: AnyCtx): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
  const len = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  noiseBuffer = buf;
  return buf;
}

/** A short sound that marks a landmark. */
export function earcon(ctx: AnyCtx, dest: AudioNode, kind: LandmarkKind | "tick" | "edge", when: number, pan = 0, level = 1) {
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(dest);
  const out = ctx.createGain();
  out.connect(p);

  if (kind === "root") {
    // Bell: two bright partials that fade.
    for (const [f, g] of [
      [1568, 0.22],
      [2349, 0.09],
      [3136, 0.04],
    ] as const) {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const e = ctx.createGain();
      e.gain.setValueAtTime(0, when);
      e.gain.linearRampToValueAtTime(g * level, when + 0.004);
      e.gain.exponentialRampToValueAtTime(0.0001, when + 0.45);
      o.connect(e).connect(out);
      o.start(when);
      o.stop(when + 0.5);
    }
    return;
  }
  if (kind === "min" || kind === "max" || kind === "edge") {
    // Wood block: high knock for a top, low knock for a bottom.
    const o = ctx.createOscillator();
    o.type = "triangle";
    const f = kind === "max" ? 1046 : kind === "min" ? 392 : 660;
    o.frequency.setValueAtTime(f * 1.5, when);
    o.frequency.exponentialRampToValueAtTime(f, when + 0.02);
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, when);
    e.gain.linearRampToValueAtTime(0.38 * level, when + 0.003);
    e.gain.exponentialRampToValueAtTime(0.0001, when + 0.14);
    o.connect(e).connect(out);
    o.start(when);
    o.stop(when + 0.16);
    return;
  }
  if (kind === "gap") {
    // Hiss for a break.
    const s = ctx.createBufferSource();
    s.buffer = noise(ctx);
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 2500;
    const e = ctx.createGain();
    e.gain.setValueAtTime(0, when);
    e.gain.linearRampToValueAtTime(0.12 * level, when + 0.01);
    e.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);
    s.connect(f).connect(e).connect(out);
    s.start(when);
    s.stop(when + 0.22);
    return;
  }
  // Click for the y-axis, a faint tick for each whole number.
  const s = ctx.createBufferSource();
  s.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = kind === "yint" ? 3200 : 5200;
  f.Q.value = 1.2;
  const e = ctx.createGain();
  const peak = (kind === "yint" ? 0.5 : 0.09) * level;
  const len = kind === "yint" ? 0.03 : 0.012;
  e.gain.setValueAtTime(0, when);
  e.gain.linearRampToValueAtTime(peak, when + 0.001);
  e.gain.exponentialRampToValueAtTime(0.0001, when + len);
  s.connect(f).connect(e).connect(out);
  s.start(when);
  s.stop(when + len + 0.01);
}

type Voice = { above: OscillatorNode; below: OscillatorNode; gA: GainNode; gB: GainNode; pan: StereoPannerNode };

function makeVoice(ctx: AnyCtx, dest: AudioNode): Voice {
  const pan = ctx.createStereoPanner();
  pan.connect(dest);
  const above = ctx.createOscillator();
  above.type = "sine";
  const gA = ctx.createGain();
  gA.gain.value = 0;
  above.connect(gA).connect(pan);
  const below = ctx.createOscillator();
  below.type = "sawtooth";
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 1400;
  lp.Q.value = 0.7;
  const gB = ctx.createGain();
  gB.gain.value = 0;
  below.connect(lp).connect(gB).connect(pan);
  return { above, below, gA, gB, pan };
}

const LEVEL_ABOVE = 0.3;
const LEVEL_BELOW = 0.16;

export type PlayOptions = { duration: number; ticks: boolean };

/** Schedule a whole graph on any audio context (live or offline). Returns the end time. */
function schedule(ctx: AnyCtx, dest: AudioNode, curve: Curve, t0: number, opts: PlayOptions): number {
  const { xs, ys, view, landmarks } = curve;
  const n = 400;
  const freq = new Float32Array(n);
  const gainA = new Float32Array(n);
  const gainB = new Float32Array(n);
  const pans = new Float32Array(n);
  let lastHz = yToHz(0, view);
  for (let i = 0; i < n; i++) {
    const idx = Math.round((i / (n - 1)) * (xs.length - 1));
    const y = ys[idx];
    const x = xs[idx];
    const ok = Number.isFinite(y);
    const inView = ok && y >= view.ymin - 1e-9 && y <= view.ymax + 1e-9;
    if (ok) lastHz = yToHz(y, view);
    freq[i] = lastHz;
    const level = inView ? 1 : ok ? 0.25 : 0;
    gainA[i] = ok && y >= 0 ? LEVEL_ABOVE * level : 0;
    gainB[i] = ok && y < 0 ? LEVEL_BELOW * level : 0;
    pans[i] = xToPan(x, view);
  }
  gainA[0] = gainB[0] = 0;
  gainA[n - 1] = gainB[n - 1] = 0;

  const v = makeVoice(ctx, dest);
  const d = opts.duration;
  v.above.frequency.setValueCurveAtTime(freq, t0, d);
  v.below.frequency.setValueCurveAtTime(freq, t0, d);
  v.gA.gain.setValueCurveAtTime(gainA, t0, d);
  v.gB.gain.setValueCurveAtTime(gainB, t0, d);
  v.pan.pan.setValueCurveAtTime(pans, t0, d);
  v.above.start(t0);
  v.below.start(t0);
  v.above.stop(t0 + d + 0.05);
  v.below.stop(t0 + d + 0.05);

  const at = (x: number) => t0 + ((x - view.xmin) / (view.xmax - view.xmin)) * d;
  for (const l of landmarks) earcon(ctx, dest, l.kind, at(l.x), xToPan(l.x, view));
  if (opts.ticks && view.xmax - view.xmin <= 24) {
    for (let x = Math.ceil(view.xmin); x <= Math.floor(view.xmax); x++) {
      if (x === 0 && landmarks.some((l) => l.kind === "yint")) continue;
      earcon(ctx, dest, "tick", at(x), xToPan(x, view));
    }
  }
  return t0 + d;
}

class Engine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private live: { gain: GainNode; end: number } | null = null;
  private scrubVoice: Voice | null = null;

  get context(): AudioContext {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctor();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.9;
      this.master.connect(comp);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    return this.ctx;
  }

  private get out(): GainNode {
    void this.context;
    return this.master as GainNode;
  }

  /** Play the whole graph. Returns when it starts and how long it lasts, in audio-clock seconds. */
  play(curve: Curve, opts: PlayOptions): { start: number; duration: number } {
    this.stop();
    const ctx = this.context;
    const gain = ctx.createGain();
    gain.connect(this.out);
    const start = ctx.currentTime + 0.12;
    const end = schedule(ctx, gain, curve, start, opts);
    this.live = { gain, end };
    return { start, duration: opts.duration };
  }

  get isPlaying(): boolean {
    return !!this.live && !!this.ctx && this.ctx.currentTime < this.live.end + 0.4;
  }

  now(): number {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  stop() {
    if (this.live && this.ctx) {
      const g = this.live.gain;
      const t = this.ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0, t + 0.04);
      setTimeout(() => g.disconnect(), 120);
    }
    this.live = null;
  }

  /** One short note for a single point, used when exploring step by step. */
  blip(x: number, y: number, view: View, mark?: LandmarkKind | null) {
    this.stop();
    const ctx = this.context;
    const t = ctx.currentTime + 0.01;
    if (Number.isFinite(y)) {
      const v = makeVoice(ctx, this.out);
      const hz = yToHz(y, view);
      v.above.frequency.value = hz;
      v.below.frequency.value = hz;
      v.pan.pan.value = xToPan(x, view);
      const g = y >= 0 ? v.gA : v.gB;
      const lvl = y >= 0 ? LEVEL_ABOVE : LEVEL_BELOW;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(lvl, t + 0.015);
      g.gain.setValueAtTime(lvl, t + 0.14);
      g.gain.linearRampToValueAtTime(0, t + 0.2);
      v.above.start(t);
      v.below.start(t);
      v.above.stop(t + 0.25);
      v.below.stop(t + 0.25);
    }
    if (mark) earcon(ctx, this.out, mark, t + (mark === "root" ? 0.2 : 0), xToPan(x, view));
  }

  earcon(kind: LandmarkKind | "tick" | "edge", x = 0, view?: View) {
    const ctx = this.context;
    earcon(ctx, this.out, kind, ctx.currentTime + 0.01, view ? xToPan(x, view) : 0);
  }

  /** Continuous tone that follows a finger or mouse. */
  scrub(x: number, y: number, view: View) {
    const ctx = this.context;
    if (!this.scrubVoice) {
      this.stop();
      this.scrubVoice = makeVoice(ctx, this.out);
      this.scrubVoice.above.start();
      this.scrubVoice.below.start();
    }
    const v = this.scrubVoice;
    const t = ctx.currentTime;
    const ok = Number.isFinite(y);
    if (ok) {
      const hz = yToHz(y, view);
      v.above.frequency.setTargetAtTime(hz, t, 0.012);
      v.below.frequency.setTargetAtTime(hz, t, 0.012);
    }
    v.pan.pan.setTargetAtTime(xToPan(x, view), t, 0.02);
    v.gA.gain.setTargetAtTime(ok && y >= 0 ? LEVEL_ABOVE : 0, t, 0.02);
    v.gB.gain.setTargetAtTime(ok && y < 0 ? LEVEL_BELOW : 0, t, 0.02);
  }

  scrubEnd() {
    const v = this.scrubVoice;
    if (!v || !this.ctx) return;
    const t = this.ctx.currentTime;
    v.gA.gain.setTargetAtTime(0, t, 0.02);
    v.gB.gain.setTargetAtTime(0, t, 0.02);
    v.above.stop(t + 0.15);
    v.below.stop(t + 0.15);
    this.scrubVoice = null;
  }
}

export const engine: Engine = typeof window === "undefined" ? (null as unknown as Engine) : new Engine();

/** Render the graph's sound to a WAV file, to send to a student on WhatsApp. */
export async function renderWav(curve: Curve, opts: PlayOptions): Promise<Blob> {
  const rate = 44100;
  const total = opts.duration + 0.9;
  const ctx = new OfflineAudioContext(2, Math.ceil(rate * total), rate);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -10;
  comp.connect(ctx.destination);
  const g = ctx.createGain();
  g.gain.value = 0.9;
  g.connect(comp);
  schedule(ctx, g, curve, 0.3, opts);
  const buf = await ctx.startRendering();
  return wavBlob(buf);
}

export function wavBlob(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const len = buf.length;
  const data = new DataView(new ArrayBuffer(44 + len * ch * 2));
  const w = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i));
  };
  w(0, "RIFF");
  data.setUint32(4, 36 + len * ch * 2, true);
  w(8, "WAVE");
  w(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, ch, true);
  data.setUint32(24, buf.sampleRate, true);
  data.setUint32(28, buf.sampleRate * ch * 2, true);
  data.setUint16(32, ch * 2, true);
  data.setUint16(34, 16, true);
  w(36, "data");
  data.setUint32(40, len * ch * 2, true);
  const chans = Array.from({ length: ch }, (_, i) => buf.getChannelData(i));
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, chans[c][i]));
      data.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}
