"use client";

import { useEffect } from "react";
import { useSettings } from "@/lib/settings";

/** Applies contrast and text size to the whole page. */
export default function SettingsSync() {
  const s = useSettings();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.contrast = s.contrast ? "high" : "normal";
    root.dataset.text = s.bigText ? "big" : "normal";
  }, [s.contrast, s.bigText]);
  return null;
}
