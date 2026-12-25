import { useSyncExternalStore } from "react";
import { getSettings } from "./settings";

/* ---------- What the app says out loud, and what it shows to screen readers ---------- */

type Msg = { id: number; text: string };
let message: Msg = { id: 0, text: "" };
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useAnnouncement(): Msg {
  return useSyncExternalStore(
    subscribe,
    () => message,
    () => message,
  );
}

let cachedVoice: SpeechSynthesisVoice | null = null;
function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  if (cachedVoice) return cachedVoice;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const prefs = [
    (v: SpeechSynthesisVoice) => v.lang === "en-NG",
    (v: SpeechSynthesisVoice) => /natural|neural/i.test(v.name) && v.lang.startsWith("en"),
    (v: SpeechSynthesisVoice) => /google uk english female|google us english|samantha|daniel/i.test(v.name),
    (v: SpeechSynthesisVoice) => v.lang === "en-GB",
    (v: SpeechSynthesisVoice) => v.lang.startsWith("en"),
  ];
  for (const p of prefs) {
    const v = voices.find(p);
    if (v) {
      cachedVoice = v;
      return v;
    }
  }
  return null;
}

if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.onvoiceschanged = () => {
    cachedVoice = null;
    pickVoice();
  };
}

export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

/** Say something with the app's own voice, if it is turned on. Resolves when finished. */
export function speak(text: string): Promise<void> {
  return new Promise((resolve) => {
    if (!canSpeak() || !getSettings().voice || !text) return resolve();
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    }
    u.rate = 1.02;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      resolve();
    };
    u.onend = finish;
    u.onerror = finish;
    // Some browsers never fire onend; don't wait forever.
    setTimeout(finish, Math.min(20000, 900 + text.length * 75));
    synth.speak(u);
  });
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}

/** Show text in the live region (for screen readers) and say it with the app voice. */
export function announce(text: string, opts: { speak?: boolean } = {}): Promise<void> {
  message = { id: message.id + 1, text };
  listeners.forEach((l) => l());
  if (opts.speak === false) return Promise.resolve();
  return speak(text);
}

/* ---------- Listening ---------- */

type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

function getRecognition(): (new () => Recognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function canListen(): boolean {
  return !!getRecognition();
}

let active: Recognition | null = null;

/** Listen for one phrase. Resolves with the alternatives heard, best first. */
export function listen(): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const R = getRecognition();
    if (!R) return reject(new Error("unsupported"));
    active?.abort();
    const r = new R();
    active = r;
    const lang = navigator.language?.startsWith("en") ? navigator.language : "en-US";
    r.lang = lang;
    r.interimResults = false;
    r.maxAlternatives = 4;
    r.continuous = false;
    let got: string[] = [];
    r.onresult = (e) => {
      const res = e.results[0];
      got = Array.from({ length: res.length }, (_, i) => res[i].transcript);
    };
    r.onerror = (e) => {
      active = null;
      reject(new Error(e.error));
    };
    r.onend = () => {
      active = null;
      resolve(got);
    };
    r.start();
  });
}

export function stopListening() {
  active?.stop();
}
