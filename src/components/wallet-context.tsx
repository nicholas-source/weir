"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { explain } from "@/lib/errors";
import type { Wallet } from "@/lib/wallet";

type WalletState = {
  address: string | null;
  wallets: Wallet[] | null;
  busy: string | null;
  error: string | null;
  loadWallets: () => Promise<void>;
  choose: (w: Wallet) => Promise<string | null>;
  setError: (e: string | null) => void;
};

const Ctx = createContext<WalletState | null>(null);

/** One wallet connection for the whole page: buying and settling share it. */
export function WalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [wallets, setWallets] = useState<Wallet[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadWallets = useCallback(async () => {
    if (wallets) return;
    try {
      const { listWallets } = await import("@/lib/wallet");
      setWallets(await listWallets());
    } catch (e) {
      setError(explain(e instanceof Error ? e.message : String(e)));
    }
  }, [wallets]);

  const choose = useCallback(async (w: Wallet) => {
    setError(null);
    setBusy(`Waiting for ${w.name}…`);
    try {
      const { connect } = await import("@/lib/wallet");
      const addr = await connect(w.id);
      setAddress(addr);
      return addr;
    } catch (e) {
      setError(explain(e instanceof Error ? e.message : String(e)));
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  return <Ctx.Provider value={{ address, wallets, busy, error, loadWallets, choose, setError }}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}

/** The wallet list, in our own style: available wallets connect; missing ones link to install. */
export function WalletPicker({ label = "Connect a testnet wallet" }: { label?: string }) {
  const { wallets, busy, choose } = useWallet();
  return (
    <>
      <h3 className="font-head text-ask font-semibold">{label}</h3>
      {!wallets && <p className="mt-3 text-small text-mist">Loading wallets…</p>}
      {wallets && (
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {wallets.map((w) => (
            <li key={w.id}>
              {w.isAvailable ? (
                <button
                  type="button"
                  onClick={() => choose(w)}
                  disabled={busy !== null}
                  className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-rule px-3 text-left font-head font-semibold hover:border-mist disabled:opacity-60"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.icon} alt="" width={24} height={24} className="size-6 rounded" />
                  {w.name}
                </button>
              ) : (
                <a
                  href={w.url}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-12 w-full items-center gap-3 rounded-lg border border-dashed border-rule px-3 font-head text-mist"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={w.icon} alt="" width={24} height={24} className="size-6 rounded opacity-60" />
                  {w.name} <span className="ml-auto text-label">install</span>
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
