"use client";

import { useState } from "react";
import { rate, stamp, usd0, usd2 } from "@/lib/format";
import { isStale, useQuote } from "./quote-context";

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
            aria-label="Invoice amount in euros"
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

/** The number's condition, in the same breath as the number, at every width. */
export function CostCondition() {
  const q = useQuote();
  if (!q) return null;
  return (
    <p className={`font-head text-ask font-semibold text-foam transition-opacity duration-200 ${isStale(q) ? "opacity-55" : "opacity-100"}`}>
      if EUR/USD fixes at or below <span className="tabular-nums">{rate(q.ceiling)}</span>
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
  const stale = isStale(q);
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

/** How far protection reaches: each series offered, with how far EUR/USD would have to rise to pass it. */
export function CeilingChoice() {
  const q = useQuote();
  if (!q || q.options.length < 2) return null;
  const spot = q.quote.spot;
  return (
    <fieldset className="mt-4">
      <legend className="font-head text-small font-semibold text-mist">Protection reaches up to EUR/USD</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {q.options.map((o) => {
          const rise = ((o.ceiling / spot - 1) * 100).toFixed(0);
          const on = o.id === q.series.id;
          return (
            <label
              key={o.id}
              className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3.5 font-head text-small font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-foam ${
                on ? "border-crest bg-[oklch(0.3_0.04_45/0.35)] text-foam" : "border-rule text-mist hover:border-mist"
              }`}
            >
              <input type="radio" name="ceiling" value={o.id} checked={on} onChange={() => q.setSeries(o.id)} className="sr-only" />
              <span className="tabular-nums">{rate(o.ceiling)}</span>
              <span className="font-medium text-dim">a {rise}% rise</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** The condition under the number, said plainly: when the ceiling holds, what happens past it,
 *  and why a payer would not simply buy the euros today. Every figure is the same quote. */
export function CostSentence() {
  const q = useQuote();
  if (!q) return null;
  const { quote } = q;
  const stale = isStale(q);
  const today = quote.notional * quote.spot;
  return (
    <div className={`max-w-[44ch] text-mist transition-opacity duration-200 lg:mt-3.5 ${stale ? "opacity-55" : "opacity-100"}`}>
      <p>
        Above {rate(q.ceiling)} the cover has paid its most, {usd0(quote.maxPayout)}, and you pay the rest. That{" "}
        {usd0(quote.maxPayout)} is locked in the vault the moment you buy; cover costs{" "}
        <b className="font-semibold text-foam">{usd2(quote.premium)}</b>
        {today > 0 && <>, {((quote.premium / today) * 100).toFixed(2)}% of what the invoice costs today</>}.
      </p>
      <p className="mt-3 text-small text-dim">
        Why not buy the euros today? That ties up {usd0(today)} now. Cover costs {usd2(quote.premium)}, and if EUR/USD falls before
        the invoice is due, you pay the lower rate.
      </p>
    </div>
  );
}

/** The chosen series' terms, in the order a payer reads them. */
export function TermsList() {
  const q = useQuote();
  if (!q) return null;
  const rows: [string, string][] = [
    ["Protection starts", rate(q.strike)],
    ["Protection ends", rate(q.ceiling)],
    ["Fixed from the oracle at", stamp(q.series.expiry)],
    ["Rate now, testnet oracle", rate(q.quote.spot, 5)],
  ];
  return (
    <dl className="mt-5 grid grid-cols-2 border-t border-rule">
      {rows.map(([k, v], i) => (
        <div key={k} className={`border-b border-rule py-3 ${i % 2 === 0 ? "pr-4" : ""}`}>
          <dt className="font-head text-label font-medium tracking-[0.02em] text-dim">{k}</dt>
          <dd className="font-head text-[1.1rem] font-bold tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}
