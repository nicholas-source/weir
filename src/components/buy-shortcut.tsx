"use client";

import { BUY_EVENT } from "./buy-panel";
import { useQuote } from "./quote-context";

/** On phones the buy panel sits below the scene; this opens it from under the headline number. */
export function BuyShortcut() {
  const q = useQuote();
  return (
    <button
      type="button"
      disabled={Boolean(q?.problem)}
      onClick={() => window.dispatchEvent(new Event(BUY_EVENT))}
      className="mt-4 min-h-12 w-full rounded-xl bg-crest disabled:opacity-50 px-5 font-head font-bold text-[oklch(0.2_0.04_35)] transition-transform active:scale-[0.98] sm:hidden"
    >
      Cover this invoice
    </button>
  );
}
