"use client";

import { useState } from "react";
import { rate, usd0, usd2 } from "@/lib/format";
import { useQuote } from "./quote-context";

const group = (n: number) => (n ? n.toLocaleString("en-US") : "");

/** "Your €[50,000] invoice, due …, costs at most": the amount is the visitor's to set. */
export function InvoiceLine({ due }: { due: string }) {
  const q = useQuote();
  const [text, setText] = useState<string | null>(null);
  if (!q) return null;
  const shown = text ?? group(q.notional);
  return (
    <p className="mt-[clamp(1.1rem,2.6vw,2rem)] font-head text-ask font-semibold text-foam">
      <label htmlFor="invoice-amount">Your </label>
      {/* The euro sign and the digits are one amount: underlined together, ringed together on focus.
          A hidden copy of the digits sizes the field exactly; the field's own padding keeps a 44 px
          touch target without moving the line. */}
      <span className="group relative inline-flex items-baseline rounded-sm outline-offset-2 focus-within:outline-2 focus-within:outline-foam">
        <span aria-hidden="true">€</span>
        <span className="inline-grid">
          <span aria-hidden="true" className="invisible col-start-1 row-start-1 whitespace-pre tabular-nums">
            {shown || "0"}
          </span>
          <input
            id="invoice-amount"
            size={1}
            inputMode="numeric"
            autoComplete="off"
            aria-describedby="invoice-hint"
            aria-invalid={q.problem ? true : undefined}
            value={shown}
            onChange={(e) => {
              const digits = e.target.value.replace(/[^0-9]/g, "").slice(0, 9);
              const n = Number(digits) || 0;
              setText(digits ? group(n) : "");
              q.setNotional(n);
            }}
            onBlur={() => setText(null)}
            className="col-start-1 row-start-1 -my-3 w-full min-w-[1ch] bg-transparent py-3 tabular-nums text-foam outline-none focus-visible:outline-none"
          />
        </span>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -bottom-1 border-b-2 border-dashed border-crest/70 group-hover:border-crest group-focus-within:border-solid group-focus-within:border-crest"
        />
      </span>{" "}
      invoice, due {due}, costs at most
    </p>
  );
}

/** Under the number: how to use the amount, or why it has no quote. */
export function InvoiceHint() {
  const q = useQuote();
  if (!q) return null;
  return (
    <p id="invoice-hint" aria-live="polite" className={`mt-2 text-small ${q.problem ? "text-spill" : "text-dim"}`}>
      {q.problem ?? "Type your own invoice amount above; the vault quotes it live."}
    </p>
  );
}

/** The headline number: the most the invoice can cost, from the vault's quote for this amount. */
export function CostNumber() {
  const q = useQuote();
  if (!q) return null;
  const maxCost = q.quote.notional * q.strike + q.quote.premium;
  const stale = q.quoting || q.notional !== q.quote.notional;
  return (
    <p
      aria-busy={stale}
      className={`mt-1 font-head text-ceiling font-extrabold tracking-[-0.035em] text-white tabular-nums transition-opacity duration-200 [font-variation-settings:'opsz'_96] ${
        stale ? "opacity-55" : "opacity-100"
      }`}
    >
      <span className="mr-[0.05em] align-[0.62em] text-[0.55em] font-bold tracking-normal text-mist">$</span>
      {usd0(maxCost).replace("$", "")}
    </p>
  );
}

/** The condition under the number, for the same quote. */
export function CostSentence() {
  const q = useQuote();
  if (!q) return null;
  const { quote } = q;
  const stale = q.quoting || q.notional !== quote.notional;
  return (
    <p className={`max-w-[40ch] text-mist transition-opacity duration-200 lg:mt-3.5 ${stale ? "opacity-55" : "opacity-100"}`}>
      as long as EUR/USD fixes at or below <b className="font-semibold text-foam">{rate(q.ceiling)}</b>. Today it would cost{" "}
      <b className="font-semibold text-foam">{usd0(quote.notional * quote.spot)}</b>. Cover is{" "}
      <b className="font-semibold text-foam">{usd2(quote.premium)}</b>, and the{" "}
      <b className="font-semibold text-foam">{usd0(quote.maxPayout)}</b> the vault could owe is locked the moment you buy.
    </p>
  );
}
