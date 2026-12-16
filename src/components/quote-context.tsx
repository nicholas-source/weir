"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { readQuote } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { ORACLE_DECIMALS, TOKEN_DECIMALS } from "@/lib/network";

const UNIT = 10 ** TOKEN_DECIMALS;
const PX = 10 ** ORACLE_DECIMALS;

export type LiveQuote = { notional: number; premium: number; maxPayout: number; spot: number; spotAt: number };

type QuoteState = {
  /** The invoice amount being typed, in whole euros; 0 while the field is empty. */
  notional: number;
  setNotional: (n: number) => void;
  /** The contract's quote for the last valid amount: the server's read until the visitor types. */
  quote: LiveQuote;
  /** The most the vault can cover right now: its free assets over the band's width. */
  capacity: number;
  strike: number;
  ceiling: number;
  quoting: boolean;
  /** Why the current amount has no quote, in words; null when it has one. */
  problem: string | null;
};

const Ctx = createContext<QuoteState | null>(null);

/** One invoice amount for the whole first screen: the number, the sentence, the scene and the buy
 *  panel all read it. Every figure for it comes from the vault's own `quote`, never the page. */
export function QuoteProvider({
  series,
  strike,
  ceiling,
  freeAssets,
  initial,
  children,
}: {
  series: number;
  strike: number;
  ceiling: number;
  freeAssets: number;
  initial: LiveQuote;
  children: React.ReactNode;
}) {
  const [notional, setNotional] = useState(initial.notional);
  const [quote, setQuote] = useState(initial);
  const [quoting, setQuoting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const capacity = Math.floor(freeAssets / (ceiling - strike));

  const tooSmall = notional < 1;
  const tooBig = notional > capacity;
  const problem = tooSmall
    ? "Enter the invoice amount in euros."
    : tooBig
      ? `The vault can lock cover on up to ${capacity.toLocaleString("en-US")} euros right now.`
      : failure;

  // Re-quote from the contract a moment after the visitor stops typing.
  useEffect(() => {
    if (notional === quote.notional || notional < 1 || notional > capacity) return;
    let live = true;
    const t = setTimeout(() => {
      setQuoting(true);
      readQuote(series, BigInt(Math.round(notional)) * BigInt(UNIT))
        .then((r) => {
          if (!live) return;
          setFailure(null);
          setQuote({
            notional,
            premium: Number(r.value.premium) / UNIT,
            maxPayout: Number(r.value.max_payout) / UNIT,
            spot: Number(r.value.spot) / PX,
            spotAt: Number(r.value.spot_timestamp),
          });
        })
        .catch((e) => live && setFailure(explain(e instanceof Error ? e.message : String(e))))
        .finally(() => live && setQuoting(false));
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [notional, quote.notional, capacity, series]);

  return (
    <Ctx.Provider value={{ notional, setNotional, quote, capacity, strike, ceiling, quoting, problem }}>{children}</Ctx.Provider>
  );
}

/** The first screen's live quote, or null outside a QuoteProvider. */
export function useQuote(): QuoteState | null {
  return useContext(Ctx);
}
