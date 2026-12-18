"use client";

import { useState } from "react";
import { hm, short, stamp, usd0 } from "@/lib/format";
import { useQuote } from "./quote-context";
import type { SceneData } from "./scene/common";
import { RibbonScene } from "./scene/ribbon";
import { SectionScene } from "./scene/section";
import { StaffScene } from "./scene/staff";

export type Variant = "section" | "staff" | "ribbon";

/** €50k, €1.2M, €900: the amount the scene is drawn for, short enough for its caption. */
const compactEur = (n: number) =>
  n >= 1e6 ? `€${+(n / 1e6).toFixed(2)}M` : n >= 1e3 ? `€${+(n / 1e3).toFixed(1)}k` : `€${n}`;

const SCENES = { section: SectionScene, staff: StaffScene, ribbon: RibbonScene } as const;

/** The signature: the invoice's cost against the weir, with every oracle record behind it one
 *  keystroke away. Server-rendered at the latest record; the scrubber walks back through the day. */
export function SignatureLive({
  data,
  variant,
  oracle,
  readAt,
  ledger,
}: {
  data: SceneData;
  variant: Variant;
  oracle: string;
  readAt: string;
  ledger: number;
}) {
  // On the first screen the visitor sets the invoice amount; the scene follows the vault's quote for it.
  const live = useQuote();
  if (live) {
    const lq = live.quote;
    data = {
      ...data,
      notional: lq.notional,
      strike: live.strike,
      ceiling: live.ceiling,
      premium: lq.premium,
      maxPayout: lq.maxPayout,
      maxCost: lq.notional * live.strike + lq.premium,
    };
  }
  const last = data.history.length - 1;
  const [index, setIndex] = useState(last);
  const p = data.history[index];
  const Scene = SCENES[variant];
  const summary = `EUR/USD over the last ${Math.round((data.history[last].t - data.history[0].t) / 3600)} hours: invoice cost ${usd0(
    data.notional * data.history[0].price,
  )} at the start, ${usd0(data.notional * data.history[last].price)} now. The ceiling is ${usd0(data.maxCost)}.`;

  return (
    <figure
      aria-label="The invoice cost, oracle record by record, against its ceiling"
      className="rounded-[18px] border border-rule bg-gradient-to-b from-river-raised to-river p-3.5 sm:p-5"
    >
      <figcaption className="flex items-baseline justify-between gap-4 font-head text-small font-semibold text-mist">
        <span>What the invoice costs, record by record</span>
        <span className="whitespace-nowrap text-foam">EUR/USD × {compactEur(data.notional)}</span>
      </figcaption>
      <p className="sr-only">{summary}</p>
      <div className="mt-2">
        <Scene data={data} index={index} />
      </div>
      <div className="mt-3">
        <label htmlFor={`scrub-${variant}`} className="block font-head text-label font-semibold text-dim">
          Oracle record {index + 1} of {last + 1}
        </label>
        <input
          id={`scrub-${variant}`}
          type="range"
          min={0}
          max={last}
          step={1}
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
          aria-valuetext={`${hm(p.t)} UTC, ${p.price.toFixed(5)}${p.stale ? ", feed paused" : ""}`}
          className="mt-1 h-11 w-full cursor-pointer accent-[var(--color-foam)]"
        />
      </div>
      <dl aria-live="polite" className="mt-1 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-body">
        <dt className="font-head text-small text-dim">Record</dt>
        <dd className="tabular-nums">
          {stamp(p.t)}
          <span
            className={`ml-2 inline-block rounded px-1.5 align-[0.1em] font-head text-label font-semibold ${
              p.stale
                ? "bg-[repeating-linear-gradient(45deg,oklch(0.42_0.02_200)_0_3px,oklch(0.34_0.02_200)_3px_6px)] text-foam"
                : "bg-[oklch(0.4_0.06_185)] text-foam"
            }`}
          >
            {p.stale ? "paused" : "live"}
          </span>
        </dd>
        {p.stale && (
          <dd className="col-span-2 -mt-0.5 mb-1 text-small text-mist">
            The oracle has repeated this exact value for over an hour. If a series&rsquo; fixing landed on a record like this,
            Weir would refuse it, void the series and refund every premium.
          </dd>
        )}
        <dt className="font-head text-small text-dim">EUR/USD</dt>
        <dd className="tabular-nums">{p.price.toFixed(5)}</dd>
        <dt className="font-head text-small text-dim">Invoice</dt>
        <dd className="tabular-nums">{usd0(data.notional * p.price)}</dd>
        <dt className="font-head text-small text-dim">Source</dt>
        <dd className="font-code text-small text-mist">
          <a
            href={`https://stellar.expert/explorer/testnet/contract/${oracle}`}
            className="underline decoration-rule underline-offset-4 hover:decoration-mist"
          >
            Reflector fiat · {short(oracle)}
          </a>{" "}
          · read {readAt.slice(11, 16)} UTC, ledger {ledger.toLocaleString("en-US")}
        </dd>
      </dl>
    </figure>
  );
}
