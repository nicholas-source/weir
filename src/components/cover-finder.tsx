"use client";

import { StrKey } from "@stellar/stellar-sdk";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Book } from "@/lib/book";
import { short } from "@/lib/format";
import { RETIRED } from "@/lib/network";
import { CoverList } from "./cover-list";
import { LAST_ADDRESS_KEY, WalletPicker, useWallet } from "./wallet-context";

/** Finds the covers an account owns, the connected wallet's or any address pasted in: in the
 *  current vault, and in the retired one when there is one. */
export function CoverFinder({ book, retired = null }: { book: Book; retired?: Book | null }) {
  const { address, loadWallets } = useWallet();
  const [typed, setTyped] = useState("");
  const [looked, setLooked] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [want, setWant] = useState(false);
  // The last account connected on this device, so a returning buyer needn't reconnect to look.
  const [remembered, setRemembered] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.resolve()
      .then(() => {
        try {
          return localStorage.getItem(LAST_ADDRESS_KEY);
        } catch {
          return null;
        }
      })
      .then((a) => live && a && StrKey.isValidEd25519PublicKey(a) && setRemembered(a));
    return () => {
      live = false;
    };
  }, []);
  const owner = looked ?? address;
  const mine = owner ? book.covers.filter((c) => c.owner === owner).reverse() : [];
  const mineRetired = owner && retired ? retired.covers.filter((c) => c.owner === owner).reverse() : [];

  const look = (e: React.FormEvent) => {
    e.preventDefault();
    const a = typed.trim().toUpperCase();
    if (!StrKey.isValidEd25519PublicKey(a)) {
      setError("That isn't a Stellar account address. It starts with G and is 56 characters long.");
      return;
    }
    setError(null);
    setLooked(a);
  };

  return (
    <div className="rounded-2xl border border-rule p-4 sm:p-5">
      <div className="grid gap-5 lg:grid-cols-2 lg:gap-8">
        <div>
          <h2 className="font-head text-ask font-semibold">With the wallet you bought with</h2>
          {address ? (
            <p className="mt-2 text-small text-mist">
              Connected as <span className="font-code">{short(address)}</span>.{" "}
              {looked && (
                <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setLooked(null)}>
                  Show this wallet&rsquo;s covers
                </button>
              )}
            </p>
          ) : want ? (
            <div className="mt-3">
              <WalletPicker label="Choose a testnet wallet" level={3} />
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  setWant(true);
                  await loadWallets();
                }}
                className="min-h-12 rounded-xl border border-foam px-5 font-head font-bold text-foam"
              >
                Connect a wallet
              </button>
              {remembered && !looked && (
                <button
                  type="button"
                  onClick={() => setLooked(remembered)}
                  className="min-h-12 rounded-xl px-2 font-head text-small font-semibold text-mist underline underline-offset-4 hover:text-foam"
                >
                  Or show <span className="font-code">{short(remembered)}</span>, last used here
                </button>
              )}
            </div>
          )}
        </div>
        <form onSubmit={look} noValidate>
          <label htmlFor="owner" className="font-head text-ask font-semibold">
            Or with any account address
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <input
              id="owner"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="G…"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "owner-error" : undefined}
              className="min-h-12 min-w-0 flex-1 rounded-lg border border-rule bg-river px-3 font-code text-small text-foam placeholder:text-mist"
            />
            <button type="submit" className="min-h-12 rounded-xl bg-crest px-5 font-head font-bold text-[oklch(0.2_0.04_35)]">
              Find covers
            </button>
          </div>
          {error && (
            <p id="owner-error" className="mt-2 text-small text-spill">
              {error}
            </p>
          )}
        </form>
      </div>

      {owner && (
        <div className="mt-6 border-t border-rule pt-5" aria-live="polite">
          <h2 className="font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
            Covers owned by <span className="font-code normal-case tracking-normal">{short(owner)}</span> · {mine.length}
          </h2>
          {mine.length > 0 ? (
            <div className="mt-3">
              <CoverList covers={mine} series={book.series} showOwner={false} />
            </div>
          ) : (
            <p className="mt-3 text-mist">
              This account hasn&rsquo;t bought cover from the current vault.{" "}
              <Link href="/" className="font-semibold text-foam underline underline-offset-4">
                Buy cover on an invoice
              </Link>
            </p>
          )}
          {retired && RETIRED && mineRetired.length > 0 && (
            <>
              <h3 className="mt-5 font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
                In the retired vault {RETIRED.label} · {mineRetired.length}
              </h3>
              <div className="mt-3">
                <CoverList covers={mineRetired} series={retired.series} showOwner={false} vault={retired.vaultAddress} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
