"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState } from "react";
import Logo from "./Logo";
import { SpeakerIcon } from "./Icons";
import { setSettings, useSettings } from "@/lib/settings";
import { announce, stopSpeaking } from "@/lib/speech";
import type { Speed } from "@/lib/sound";

const NAV = [
  { href: "/", label: "Hear a graph", short: "Hear" },
  { href: "/lessons", label: "Lessons", short: "Lessons" },
  { href: "/practice", label: "Practice", short: "Practice" },
  { href: "/teachers", label: "For teachers", short: "Teachers" },
];

export default function SiteHeader() {
  const path = usePathname();
  const s = useSettings();
  const [open, setOpen] = useState(false);
  const panelId = useId();

  const toggleVoice = () => {
    const next = !s.voice;
    if (!next) stopSpeaking();
    setSettings({ voice: next });
    void announce(next ? "App voice on." : "App voice off. Your screen reader will read updates.", { speak: next });
  };

  return (
    <header className="relative z-20 border-b border-white/10 bg-board-deep/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-1.5 gap-y-2 px-5 py-3 md:gap-x-6">
        <Link href="/" className="flex items-center gap-2.5 rounded-lg text-xl font-extrabold tracking-tight">
          <Logo className="h-8 w-8 md:h-9 md:w-9" />
          Hearboard
        </Link>
        <nav aria-label="Main" className="order-3 w-full md:order-none md:w-auto">
          <ul className="-mx-2 flex flex-wrap justify-between md:mx-0 md:justify-start md:gap-x-1">
            {NAV.map((n) => {
              const current = n.href === "/" ? path === "/" : path.startsWith(n.href);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={current ? "page" : undefined}
                    className={`block whitespace-nowrap rounded-lg px-2 py-1.5 font-semibold md:px-3 ${current ? "bg-chalk text-ink" : "text-chalk hover:bg-white/10"}`}
                  >
                    <span className="md:hidden">{n.short}</span>
                    <span className="hidden md:inline">{n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-1 md:gap-2">
          <button type="button" className="btn btn-quiet" aria-pressed={s.voice} onClick={toggleVoice}>
            <SpeakerIcon on={s.voice} />
            <span className="max-md:sr-only">App voice {s.voice ? "on" : "off"}</span>
            <span className="sr-only">. Turn this off if you use a screen reader.</span>
          </button>
          <button type="button" className="btn btn-quiet" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
            Settings
          </button>
        </div>
      </div>
      {open && (
        <div id={panelId} className="border-t border-white/10 bg-board-deep">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-5 py-4">
            <button type="button" className="btn" aria-pressed={s.contrast} onClick={() => setSettings({ contrast: !s.contrast })}>
              High contrast
            </button>
            <button type="button" className="btn" aria-pressed={s.bigText} onClick={() => setSettings({ bigText: !s.bigText })}>
              Bigger text
            </button>
            <button type="button" className="btn" aria-pressed={s.ticks} onClick={() => setSettings({ ticks: !s.ticks })}>
              Tick on every whole number
            </button>
            <fieldset className="flex items-center gap-2">
              <legend className="sr-only">Playback speed</legend>
              <span aria-hidden="true" className="font-semibold text-chalk-dim">
                Speed
              </span>
              {(["slow", "normal", "fast"] as Speed[]).map((sp) => (
                <button key={sp} type="button" className="btn" aria-pressed={s.speed === sp} onClick={() => setSettings({ speed: sp })}>
                  <span className="sr-only">Speed: </span>
                  {sp[0].toUpperCase() + sp.slice(1)}
                </button>
              ))}
            </fieldset>
          </div>
        </div>
      )}
    </header>
  );
}
