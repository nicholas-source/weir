"use client";

import { useState } from "react";

/** Copies this page's address, so a cover note can travel with its invoice. */
export function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="min-h-11 rounded-lg border border-foam px-4 font-head text-small font-bold text-foam hover:bg-[oklch(0.33_0.035_200)]"
    >
      <span aria-live="polite">{copied ? "Link copied" : "Copy the link to this note"}</span>
    </button>
  );
}
