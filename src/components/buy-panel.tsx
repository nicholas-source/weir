"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BuyCommand } from "@/components/buy-command";
import { CoverNoteView, type NoteData } from "@/components/cover-note";
import { readCover, readQuote, readSeries } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { short, usd0, usd2 } from "@/lib/format";
import { CONTRACTS } from "@/lib/network";
import type { Balances } from "@/lib/tx";
import { useQuote } from "./quote-context";
import { WalletPicker, useWallet } from "./wallet-context";

const UNIT = 10_000_000;
const PX = 1e14;

type Quote = { premium: number; maxPayout: number; spot: number };
type Step = "closed" | "wallets" | "ready";

/** Dispatched on window to open the buy panel from elsewhere on the page. */
export const BUY_EVENT = "weir:buy";

/** Buying cover from a browser wallet: connect, get test USDC if needed, quote, buy, and see the
 *  cover note read back from the chain. Every step is a real testnet transaction or read. */
export function BuyPanel({ series: seriesProp, strike: strikeProp, defaultNotional, freeAssets }: { series: number; strike: number; defaultNotional: number; freeAssets: number }) {
  const [open, setOpen] = useState(false);
  const wallet = useWallet();
  const address = wallet.address;
  const step: Step = !open ? "closed" : address ? "ready" : "wallets";
  const [bal, setBal] = useState<Balances | null>(null);
  // On the first screen the amount is shared with the headline; elsewhere the panel keeps its own.
  const shared = useQuote();
  const [ownNotional, setOwnNotional] = useState(defaultNotional);
  const notional = shared?.notional ?? ownNotional;
  // The series too: on the first screen the visitor chooses how far protection reaches.
  const series = shared?.series.id ?? seriesProp;
  const strike = shared?.strike ?? strikeProp;
  const setNotional = shared?.setNotional ?? setOwnNotional;
  const [quote, setQuote] = useState<Quote | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bought, setBought] = useState<{ hash: string; note: NoteData } | null>(null);
  const [funded, setFunded] = useState<string | null>(null);

  const openPanel = async () => {
    setOpen(true);
    setError(null);
    await wallet.loadWallets();
  };

  // The phone shortcut under the headline number asks for the panel with this event.
  const { loadWallets } = wallet;
  useEffect(() => {
    const onAsk = () => {
      setOpen(true);
      setError(null);
      loadWallets();
      document.getElementById("buy")?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    };
    window.addEventListener(BUY_EVENT, onAsk);
    return () => window.removeEventListener(BUY_EVENT, onAsk);
  }, [loadWallets]);

  const refreshBalances = useCallback(async (addr: string) => {
    const { balances } = await import("@/lib/tx");
    setBal(await balances(addr));
  }, []);

  // Balances for the connected account, re-read whenever the account changes.
  useEffect(() => {
    if (!address || !open) return;
    let live = true;
    (async () => {
      const { balances } = await import("@/lib/tx");
      const b = await balances(address);
      if (live) setBal(b);
    })().catch(() => {});
    return () => {
      live = false;
    };
  }, [address, open]);

  // A live quote for the amount typed, from the vault's own quote function.
  useEffect(() => {
    if (step === "closed" || !(notional > 0)) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const q = await readQuote(series, BigInt(Math.round(notional)) * BigInt(UNIT));
        if (live) setQuote({ premium: Number(q.value.premium) / UNIT, maxPayout: Number(q.value.max_payout) / UNIT, spot: Number(q.value.spot) / PX });
      } catch (e) {
        if (live) setError(explain(e instanceof Error ? e.message : String(e)));
      }
    }, 350);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [step, notional, series]);

  const needUsdc = quote && bal ? (bal.usdc ?? 0) < quote.premium : false;
  const tooBig = quote ? quote.maxPayout > freeAssets : false;

  const fund = async () => {
    if (!address || !quote) return;
    setError(null);
    setBusy("Getting test USDC: approve one transaction in your wallet…");
    try {
      const { getTestUsdc } = await import("@/lib/tx");
      const want = Math.max(50, Math.ceil(quote.premium * 1.2));
      const { hash } = await getTestUsdc(address, want);
      setFunded(hash);
      await refreshBalances(address);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const buy = async () => {
    if (!address || !quote) return;
    setError(null);
    setBusy("Buying cover: approve the transaction in your wallet…");
    try {
      const { buyCover } = await import("@/lib/tx");
      // The quote holds for its oracle slot; a little headroom covers a slot change in between.
      const { hash, cover } = await buyCover(address, series, notional, quote.premium * 1.005);
      const [c, s] = await Promise.all([readCover(cover), readSeries(series)]);
      setBought({
        hash,
        note: {
          vault: CONTRACTS.vault,
          cover,
          series,
          notional: Number(c.value.notional) / UNIT,
          premium: Number(c.value.premium) / UNIT,
          maxPayout: Number(c.value.max_payout) / UNIT,
          strike: Number(s.value.terms.strike) / PX,
          ceiling: Number(s.value.terms.bound) / PX,
          expiry: Number(s.value.terms.expiry),
          status: s.value.status[0],
          claimed: c.value.claimed,
          fixingPrice: null,
          payout: null,
        },
      });
      await refreshBalances(address);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  if (bought) {
    return (
      <div className="mt-6" aria-live="polite">
        <p className="font-head text-ask font-semibold text-foam">
          Funded. Your cover is on testnet:{" "}
          <a className="underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/tx/${bought.hash}`}>
            {bought.hash.slice(0, 8)}…
          </a>
        </p>
        <div className="mt-4">
          <CoverNoteView r={bought.note} minted />
        </div>
        <p className="mt-4 flex flex-wrap gap-x-5 font-head font-semibold">
          <Link className="inline-flex min-h-11 items-center text-foam underline underline-offset-4" href={`/cover/${bought.note.cover}`}>
            Open this cover&rsquo;s page
          </Link>
          <Link className="inline-flex min-h-11 items-center text-foam underline underline-offset-4" href="/covers">
            All your covers
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div id="buy" className="mt-6 scroll-mt-4">
      {step === "closed" && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
          <button
            type="button"
            onClick={openPanel}
            disabled={Boolean(shared?.problem)}
            className="min-h-[52px] rounded-xl bg-crest disabled:cursor-not-allowed disabled:opacity-50 px-6 font-head text-[1.08rem] font-bold text-[oklch(0.2_0.04_35)] transition-transform active:scale-[0.98] max-sm:w-full"
          >
            Cover this invoice
          </button>
          <span className="font-head text-small text-mist">With a Stellar wallet on testnet. Test USDC is one click inside.</span>
        </div>
      )}

      {step !== "closed" && (
        <section aria-label="Buy cover" className="relative rounded-2xl border border-rule bg-river-raised p-4 sm:p-5">
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setError(null);
            }}
            disabled={busy !== null}
            className="absolute top-2 right-2 min-h-11 rounded-lg px-3 font-head text-small font-semibold text-mist hover:text-foam disabled:opacity-50"
          >
            Cancel
          </button>
          {step === "wallets" && (
            <>
              <WalletPicker />
              <details className="mt-4 text-small text-mist">
                <summary className="min-h-11 cursor-pointer py-2 font-head font-semibold">No wallet? Buy from a terminal instead</summary>
                {quote ? (
                  <BuyCommand vault={CONTRACTS.vault} series={series} notional={notional} maxPremium={quote.premium} />
                ) : (
                  <p className="mt-2 text-small text-mist">Quoting this amount from the vault…</p>
                )}
              </details>
            </>
          )}

          {step === "ready" && address && (
            <>
              <h2 className="pr-20 font-head text-ask font-semibold">Cover this invoice</h2>
              <p className="mt-1 flex flex-wrap items-center gap-x-3 text-small text-mist">
                <span className="font-code">
                  {short(address)} · {bal ? `${bal.xlm.toFixed(0)} XLM, ${bal.usdc === null ? "no USDC trustline" : `${bal.usdc.toFixed(2)} USDC`}` : "…"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    wallet.disconnect();
                    setBal(null);
                    setQuote(null);
                  }}
                  disabled={busy !== null}
                  className="min-h-11 font-head font-semibold text-foam underline underline-offset-4 disabled:opacity-50"
                >
                  Switch wallet
                </button>
              </p>
              <label htmlFor="notional" className="mt-4 block font-head text-label font-semibold text-dim">
                Invoice amount (EUR)
              </label>
              <input
                id="notional"
                inputMode="numeric"
                value={notional ? notional.toLocaleString("en-US") : ""}
                onChange={(e) => setNotional(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)}
                className="mt-1 min-h-12 w-full rounded-lg border border-rule bg-river px-3 font-head text-[1.15rem] font-bold tabular-nums text-foam"
              />
              <dl className="mt-3 grid grid-cols-2 gap-y-1 text-body tabular-nums">
                {shared && (
                  <>
                    <dt className="text-mist">Protection</dt>
                    <dd className="text-right font-semibold">
                      {shared.strike.toFixed(4)} to {shared.ceiling.toFixed(4)}
                    </dd>
                  </>
                )}
                <dt className="text-mist">Costs at most</dt>
                <dd className="text-right font-semibold">{quote ? usd0(notional * strike + quote.premium) : "…"}</dd>
                <dt className="text-mist">Premium</dt>
                <dd className="text-right font-semibold">{quote ? usd2(quote.premium) : "…"}</dd>
                <dt className="text-mist">Locked in the vault</dt>
                <dd className="text-right font-semibold">{quote ? usd0(quote.maxPayout) : "…"}</dd>
              </dl>
              {tooBig && (
                <p className="mt-3 text-small text-spill">
                  The vault has {usd0(freeAssets)} free, so it can&rsquo;t lock {usd0(quote!.maxPayout)} for this amount. Try a smaller invoice.
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-3">
                {needUsdc && (
                  <button
                    type="button"
                    onClick={fund}
                    disabled={busy !== null}
                    className="min-h-12 rounded-xl border border-foam px-5 font-head font-bold text-foam disabled:opacity-60"
                  >
                    Get test USDC
                  </button>
                )}
                <button
                  type="button"
                  onClick={buy}
                  disabled={busy !== null || !quote || needUsdc || tooBig || notional <= 0}
                  className="min-h-12 rounded-xl bg-crest px-6 font-head font-bold text-[oklch(0.2_0.04_35)] disabled:opacity-50"
                >
                  {quote ? `Buy cover for ${usd2(quote.premium)}` : "Quoting…"}
                </button>
              </div>
              {needUsdc && (
                <p className="mt-2 text-small text-dim">
                  Friendbot funds a new account with test XLM; one transaction then adds USDC and swaps XLM for it on the testnet
                  exchange, whose rate is not a market price.
                </p>
              )}
              {funded && (
                <p className="mt-2 text-small text-mist">
                  Test USDC received:{" "}
                  <a className="underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/tx/${funded}`}>
                    {funded.slice(0, 8)}…
                  </a>
                </p>
              )}
            </>
          )}

          <div aria-live="polite" className="mt-3 min-h-6 text-small">
            {(busy ?? wallet.busy) && <p className="text-mist">{busy ?? wallet.busy}</p>}
            {(error ?? wallet.error) && <p className="text-spill">{error ?? wallet.error}</p>}
          </div>
        </section>
      )}
    </div>
  );
}
