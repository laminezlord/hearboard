import { useSyncExternalStore } from "react";
import type { Speed } from "./sound";

export type Settings = {
  voice: boolean;
  contrast: boolean;
  bigText: boolean;
  speed: Speed;
  ticks: boolean;
};

const DEFAULTS: Settings = { voice: true, contrast: false, bigText: false, speed: "normal", ticks: true };
const KEY = "hearboard.settings.v1";

let current: Settings = DEFAULTS;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) current = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) };
  } catch {
    // Storage can be blocked; defaults are fine.
  }
}

export function getSettings(): Settings {
  load();
  return current;
}

export function setSettings(patch: Partial<Settings>) {
  load();
  current = { ...current, ...patch };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Ignore.
  }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, () => DEFAULTS);
}

/** Small helper for any value kept in localStorage, such as practice scores. */
export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore.
  }
}
