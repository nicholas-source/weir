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
  /** Forget the connected account here, so another wallet can be chosen. */
  disconnect: () => void;
  setError: (e: string | null) => void;
};

/** The last account connected on this device: a public address only, never a key. */
export const LAST_ADDRESS_KEY = "weir:last-address";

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
      try {
        localStorage.setItem(LAST_ADDRESS_KEY, addr);
      } catch {
        // Storage can be unavailable (private mode); remembering is only a convenience.
      }
      return addr;
    } catch (e) {
      setError(explain(e instanceof Error ? e.message : String(e)));
      return null;
    } finally {
      setBusy(null);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setError(null);
  }, []);

  return <Ctx.Provider value={{ address, wallets, busy, error, loadWallets, choose, disconnect, setError }}>{children}</Ctx.Provider>;
}

export function useWallet(): WalletState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWallet outside WalletProvider");
  return v;
}

/** The wallet list, in our own style: available wallets connect; missing ones link to install. */
export function WalletPicker({ label = "Connect a testnet wallet", level = 2 }: { label?: string; level?: 2 | 3 }) {
  const { wallets, busy, choose } = useWallet();
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <>
      <Heading className="font-head text-ask font-semibold">{label}</Heading>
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
