"use client";

import { useAnnouncement } from "@/lib/speech";

/** Screen readers read whatever appears here. */
export default function LiveRegion() {
  const msg = useAnnouncement();
  return (
    <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
      {/* The key makes repeated messages get read again. */}
      <span key={msg.id}>{msg.text}</span>
    </div>
  );
}
