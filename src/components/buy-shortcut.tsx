"use client";

import { BUY_EVENT } from "./buy-panel";

/** On phones the buy panel sits below the scene; this opens it from under the headline number. */
export function BuyShortcut() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(BUY_EVENT))}
      className="mt-4 min-h-12 w-full rounded-xl bg-crest px-5 font-head font-bold text-[oklch(0.2_0.04_35)] transition-transform active:scale-[0.98] sm:hidden"
    >
      Cover this invoice
    </button>
  );
}
