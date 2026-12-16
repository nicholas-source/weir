"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { readQuote } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { ORACLE_DECIMALS, TOKEN_DECIMALS } from "@/lib/network";

const UNIT = 10 ** TOKEN_DECIMALS;
const PX = 10 ** ORACLE_DECIMALS;

export type SeriesOption = { id: number; strike: number; ceiling: number; expiry: number; premium: number; maxPayout: number };
export type LiveQuote = { series: number; notional: number; premium: number; maxPayout: number; spot: number; spotAt: number };

type QuoteState = {
  /** The series offered to buyers, widest first, with their quotes for the opening amount. */
  options: SeriesOption[];
  series: SeriesOption;
  setSeries: (id: number) => void;
  /** The invoice amount being typed, in whole euros; 0 while the field is empty. */
  notional: number;
  setNotional: (n: number) => void;
  /** The contract's quote for the last valid amount on the chosen series: the server's read until it changes. */
  quote: LiveQuote;
  /** The most the vault can cover on the chosen series right now: its free assets over the band's width. */
  capacity: number;
  strike: number;
  ceiling: number;
  quoting: boolean;
  /** Why the current amount has no quote, in words; null when it has one. */
  problem: string | null;
};

const Ctx = createContext<QuoteState | null>(null);

/** One invoice amount and one choice of series for the whole first screen: the number, the
 *  sentence, the scene and the buy panel all read them. Every figure comes from the vault's own
 *  `quote`, never the page. */
export function QuoteProvider({
  options,
  freeAssets,
  initial,
  children,
}: {
  options: SeriesOption[];
  freeAssets: number;
  initial: LiveQuote;
  children: React.ReactNode;
}) {
  const [seriesId, setSeries] = useState(initial.series);
  const [notional, setNotional] = useState(initial.notional);
  const [quote, setQuote] = useState(initial);
  const [quoting, setQuoting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const series = options.find((o) => o.id === seriesId) ?? options[0];
  const capacity = Math.floor(freeAssets / (series.ceiling - series.strike));

  const tooSmall = notional < 1;
  const tooBig = notional > capacity;
  const problem = tooSmall
    ? "Enter the invoice amount in euros."
    : tooBig
      ? `The vault can lock this cover on up to ${capacity.toLocaleString("en-US")} euros right now.`
      : failure;

  // Re-quote from the contract a moment after the visitor stops typing or picks another series.
  useEffect(() => {
    if ((notional === quote.notional && series.id === quote.series) || notional < 1 || notional > capacity) return;
    let live = true;
    const t = setTimeout(() => {
      setQuoting(true);
      readQuote(series.id, BigInt(Math.round(notional)) * BigInt(UNIT))
        .then((r) => {
          if (!live) return;
          setFailure(null);
          setQuote({
            series: series.id,
            notional,
            premium: Number(r.value.premium) / UNIT,
            maxPayout: Number(r.value.max_payout) / UNIT,
            spot: Number(r.value.spot) / PX,
            spotAt: Number(r.value.spot_timestamp),
          });
        })
        .catch((e) => live && setFailure(explain(e instanceof Error ? e.message : String(e))))
        .finally(() => live && setQuoting(false));
    }, 300);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [notional, quote.notional, quote.series, series.id, capacity]);

  return (
    <Ctx.Provider
      value={{ options, series, setSeries, notional, setNotional, quote, capacity, strike: series.strike, ceiling: series.ceiling, quoting, problem }}
    >
      {children}
    </Ctx.Provider>
  );
}

/** The first screen's live quote, or null outside a QuoteProvider. */
export function useQuote(): QuoteState | null {
  return useContext(Ctx);
}

/** Whether what's on screen still belongs to the amount and series the visitor chose. */
export const isStale = (q: QuoteState) => q.quoting || q.notional !== q.quote.notional || q.series.id !== q.quote.series;
