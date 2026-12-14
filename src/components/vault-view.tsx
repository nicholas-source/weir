"use client";

import { useCallback, useEffect, useState } from "react";
import { readMaxWithdrawShares, readPreviewWithdraw, readShares, readVault, type VaultState } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { short, usd2 } from "@/lib/format";
import { CONTRACTS } from "@/lib/network";
import { WalletPicker, useWallet } from "./wallet-context";

const UNIT = 1e7;

type Position = { shares: bigint; value: number; withdrawableShares: bigint; withdrawable: number; usdc: number | null };

/** The vault, for the people who fund it: what it holds, how much is locked behind open cover,
 *  and a liquidity provider's own position. Withdrawals stop at what is not locked. */
export function VaultView() {
  const { address, loadWallets } = useWallet();
  const [state, setState] = useState<VaultState | null>(null);
  const [pos, setPos] = useState<Position | null>(null);
  const [amount, setAmount] = useState("100");
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string; hash?: string } | null>(null);
  const [wantWallet, setWantWallet] = useState(false);

  const read = useCallback(async (who: string | null) => {
    const st = (await readVault()).value;
    if (!who) return { st, p: null };
    const [shares, maxShares, { balances }] = await Promise.all([
      readShares(who).then((r) => BigInt(r.value)),
      readMaxWithdrawShares(who).then((r) => BigInt(r.value)),
      import("@/lib/tx"),
    ]);
    const [value, withdrawable, bal] = await Promise.all([
      shares > BigInt(0) ? readPreviewWithdraw(shares).then((r) => Number(r.value) / UNIT) : Promise.resolve(0),
      maxShares > BigInt(0) ? readPreviewWithdraw(maxShares).then((r) => Number(r.value) / UNIT) : Promise.resolve(0),
      balances(who),
    ]);
    return { st, p: { shares, value, withdrawableShares: maxShares, withdrawable, usdc: bal.usdc } };
  }, []);

  useEffect(() => {
    let live = true;
    read(address)
      .then(({ st, p }) => {
        if (!live) return;
        setState(st);
        setPos(p);
      })
      .catch((e) => live && setNotice({ kind: "err", text: explain(e instanceof Error ? e.message : String(e)) }));
    return () => {
      live = false;
    };
  }, [address, read]);

  const act = async (label: string, run: (a: string) => Promise<{ hash: string }>, done: string) => {
    if (!address) {
      setWantWallet(true);
      await loadWallets();
      return;
    }
    setNotice(null);
    setBusy(label);
    try {
      const { hash } = await run(address);
      setNotice({ kind: "ok", text: done, hash });
      const { st, p } = await read(address);
      setState(st);
      setPos(p);
    } catch (e) {
      setNotice({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const usdc = Number(amount.replace(/[^0-9.]/g, "")) || 0;
  const total = state ? Number(state.total_assets) / UNIT : null;
  const locked = state ? Number(state.locked) / UNIT : null;
  const free = state ? Number(state.free_assets) / UNIT : null;
  const button = "min-h-12 rounded-xl px-5 font-head font-bold disabled:opacity-50";

  return (
    <section aria-labelledby="vault-h" className="border-t border-rule pt-[clamp(2rem,5vw,4rem)] pb-[clamp(2rem,4vw,3rem)]">
      <div className="grid gap-[clamp(1.5rem,4vw,3.5rem)] lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:items-start">
        <div>
          <h2 id="vault-h" className="font-head text-h2 font-bold tracking-[-0.02em]">
            The vault behind every cover
          </h2>
          <p className="mt-3 max-w-[38ch] text-mist">
            Liquidity providers fund the payouts and earn the premiums. Whatever an open cover could owe stays locked until its series
            settles; only the rest can be withdrawn.
          </p>
          <p className="mt-3 text-small text-dim">
            Vault{" "}
            <a className="font-code underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/contract/${CONTRACTS.vault}`}>
              {short(CONTRACTS.vault)}
            </a>
            , read live from testnet. Its liquidity is seeded by this project.
          </p>
        </div>

        <div className="rounded-2xl border border-rule p-4 sm:p-5">
          <dl className="grid grid-cols-3 gap-3 tabular-nums">
            {[
              ["Total", total],
              ["Locked behind cover", locked],
              ["Free", free],
            ].map(([k, v]) => (
              <div key={k as string}>
                <dt className="font-head text-label font-semibold text-dim">{k}</dt>
                <dd className="font-head text-[clamp(1.05rem,0.95rem+0.6vw,1.45rem)] font-bold">{v == null ? "…" : usd2(v as number)}</dd>
              </div>
            ))}
          </dl>
          {total != null && locked != null && (
            <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[oklch(0.33_0.03_200)]" role="img" aria-label={`${((locked / total) * 100).toFixed(1)}% of the vault is locked behind open cover`}>
              <div className="h-full bg-crest" style={{ width: `${Math.max(0.5, (locked / total) * 100)}%` }} />
            </div>
          )}

          <div className="mt-5 border-t border-rule pt-4">
            {!address && !wantWallet && (
              <button type="button" onClick={() => act("", async () => ({ hash: "" }), "")} className={`${button} border border-foam text-foam`}>
                Connect to provide liquidity
              </button>
            )}
            {!address && wantWallet && <WalletPicker label="Connect a testnet wallet" />}
            {address && (
              <>
                <p className="font-code text-small text-mist">
                  {short(address)} · {pos?.usdc == null ? "no USDC" : `${pos.usdc.toFixed(2)} USDC in wallet`}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-y-1 text-body tabular-nums">
                  <dt className="text-mist">Your position</dt>
                  <dd className="text-right font-semibold">{pos ? usd2(pos.value) : "…"}</dd>
                  <dt className="text-mist">Withdrawable now</dt>
                  <dd className="text-right font-semibold">{pos ? usd2(pos.withdrawable) : "…"}</dd>
                </dl>
                <label htmlFor="lp-amount" className="mt-4 block font-head text-label font-semibold text-dim">
                  Deposit (USDC)
                </label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <input
                    id="lp-amount"
                    inputMode="decimal"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="min-h-12 w-40 rounded-lg border border-rule bg-river px-3 font-head text-[1.1rem] font-bold tabular-nums text-foam"
                  />
                  <button
                    type="button"
                    disabled={busy !== null || usdc <= 0 || (pos?.usdc ?? 0) < usdc}
                    onClick={() =>
                      act("Depositing…", async (a) => (await import("@/lib/tx")).depositAssets(a, usdc), `Deposited ${usd2(usdc)}; shares minted.`)
                    }
                    className={`${button} bg-crest text-[oklch(0.2_0.04_35)]`}
                  >
                    Deposit
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null || !pos || pos.withdrawableShares <= BigInt(0)}
                    onClick={() =>
                      act(
                        "Withdrawing…",
                        async (a) => (await import("@/lib/tx")).withdrawShares(a, pos!.withdrawableShares),
                        `Withdrew ${usd2(pos!.withdrawable)}.`,
                      )
                    }
                    className={`${button} border border-foam text-foam`}
                  >
                    Withdraw {pos && pos.withdrawable > 0 ? usd2(pos.withdrawable) : ""}
                  </button>
                </div>
                {pos?.usdc != null && pos.usdc < usdc && <p className="mt-2 text-small text-dim">Your wallet holds less USDC than that.</p>}
              </>
            )}
            <div aria-live="polite" className="mt-3 min-h-6 text-small">
              {busy && <p className="text-mist">{busy}</p>}
              {notice && (
                <p className={notice.kind === "ok" ? "text-foam" : "text-spill"}>
                  {notice.text}{" "}
                  {notice.hash && (
                    <a className="underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/tx/${notice.hash}`}>
                      {notice.hash.slice(0, 8)}…
                    </a>
                  )}
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
