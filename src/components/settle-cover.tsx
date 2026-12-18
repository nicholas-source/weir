"use client";

import { useState } from "react";
import { explain } from "@/lib/errors";
import { usd2 } from "@/lib/format";
import { TxLink } from "./tx-link";
import { WalletPicker, useWallet } from "./wallet-context";

/** Pays a fixed cover, or refunds a void one, from this page. Anyone may send it; the contract
 *  pays the cover's owner. */
export function SettleCover({ cover, refund, owed, vault }: { cover: number; refund: boolean; owed: number; vault?: string }) {
  const { address, loadWallets, busy: walletBusy, error: walletError } = useWallet();
  const [want, setWant] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!address) {
      setWant(true);
      await loadWallets();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const { claimCover } = await import("@/lib/tx");
      const { hash } = await claimCover(address, cover, vault);
      setDone(hash);
    } catch (e) {
      setError(explain(e instanceof Error ? e.message : String(e)));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <p aria-live="polite" className="text-foam">
        {refund ? "Refunded" : "Paid"} to the cover&rsquo;s owner: <TxLink hash={done} />
      </p>
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={send}
        disabled={busy}
        className="min-h-12 rounded-xl bg-crest px-5 font-head font-bold text-[oklch(0.2_0.04_35)] disabled:opacity-50"
      >
        {refund ? `Refund ${usd2(owed)} to the owner` : owed > 0 ? `Pay ${usd2(owed)} to the owner` : "Close the cover (it pays nothing)"}
      </button>
      {want && !address && (
        <div className="mt-4 rounded-2xl border border-rule bg-river-raised p-4">
          <WalletPicker label="Connect a testnet wallet to send it" level={3} />
        </div>
      )}
      <div aria-live="polite" className="mt-2 min-h-6 text-small">
        {(busy || walletBusy) && <p className="text-mist">{walletBusy ?? "Approve the transaction in your wallet…"}</p>}
        {(error ?? walletError) && <p className="text-spill">{error ?? walletError}</p>}
      </div>
    </div>
  );
}
