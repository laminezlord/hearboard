import type { Metadata, Viewport } from "next";
import "@fontsource-variable/atkinson-hyperlegible-next";
import "@fontsource-variable/atkinson-hyperlegible-mono";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import LiveRegion from "@/components/LiveRegion";
import SettingsSync from "@/components/SettingsSync";

export const metadata: Metadata = {
  title: "Hearboard: graphs you can hear",
  description:
    "Hearboard turns maths graphs into sound, so blind and low-vision students can learn graphs by ear. Type or say an equation and listen.",
  applicationName: "Hearboard",
};

export const viewport: Viewport = {
  themeColor: "#133b35",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-curve focus:px-4 focus:py-2 focus:font-bold focus:text-ink"
        >
          Skip to the board
        </a>
        <SettingsSync />
        <div className="relative z-10 flex min-h-dvh flex-col">
          <SiteHeader />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <footer className="mx-auto w-full max-w-6xl px-5 pb-8 pt-12 text-sm text-chalk-dim">
            Hearboard works best in Chrome or Edge with headphones on. Sound plays on your device; nothing you type is stored.
          </footer>
        </div>
        <LiveRegion />
      </body>
    </html>
  );
}
