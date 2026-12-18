// Read-only access to the Weir vault and the Reflector oracles, by simulating contract calls
// against the testnet RPC. Nothing here signs or submits a transaction.
import {
  Account,
  BASE_FEE,
  Contract,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
  xdr,
} from "@stellar/stellar-sdk";
import { CONTRACTS, NETWORK, READER } from "./network";

const server = new rpc.Server(NETWORK.rpcUrl);

export type Read<T> = { value: T; ledger: number };

/** The public RPC sheds load ("preflight queue full; retry later", HTTP 429, dropped connections).
 *  Those are retried with backoff; a contract's own answer, including an error, never is. */
const TRANSIENT = /queue full|retry later|429|too many|ECONNRESET|ETIMEDOUT|socket hang up|fetch failed|network|timeout|503|502/i;

async function withRetry<T>(call: () => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await call();
    } catch (e) {
      const text = e instanceof Error ? e.message : JSON.stringify(e);
      if (i >= attempts - 1 || !TRANSIENT.test(text)) throw e;
      await new Promise((r) => setTimeout(r, 400 * 2 ** i + Math.random() * 200));
    }
  }
}

/** Simulates `method` on `contract` and decodes its return value. */
export async function simulate<T>(contract: string, method: string, ...args: xdr.ScVal[]): Promise<Read<T>> {
  const tx = new TransactionBuilder(new Account(READER, "0"), {
    fee: BASE_FEE,
    networkPassphrase: NETWORK.passphrase,
  })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await withRetry(() => server.simulateTransaction(tx));
  if (rpc.Api.isSimulationError(sim)) {
    throw new Error(`${method} on ${contract.slice(0, 6)}: ${sim.error}`);
  }
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) {
    throw new Error(`${method} on ${contract.slice(0, 6)}: no result`);
  }
  return { value: scValToNative(sim.result.retval) as T, ledger: sim.latestLedger };
}

export const u32 = (n: number) => nativeToScVal(n, { type: "u32" });
export const u64 = (n: number | bigint) => nativeToScVal(BigInt(n), { type: "u64" });
export const i128 = (n: bigint) => nativeToScVal(n, { type: "i128" });
/** A Reflector asset name: `Other(Symbol)`. */
export const otherAsset = (symbol: string) =>
  xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol(symbol)]);

// ---- contract shapes, as scValToNative decodes them ----

export type PriceData = { price: bigint; timestamp: bigint };

export type VaultState = {
  asset: string;
  total_assets: bigint;
  locked: bigint;
  free_assets: bigint;
  total_shares: bigint;
};

export type SeriesTerms = {
  oracle: string;
  asset: [string, string];
  kind: [string];
  strike: bigint;
  bound: bigint;
  expiry: bigint;
  sigma: bigint;
  max_unchanged_slots: number;
  guard: [string, { oracle: string; asset: [string, string]; max_divergence_bps: number }?];
};

export type Series = {
  terms: SeriesTerms;
  price_decimals: number;
  sold: bigint;
  premiums: bigint;
  locked: bigint;
  status: [string];
  fixing_price: bigint;
  fixing_timestamp: bigint;
  payout_per_unit: bigint;
};

export type Quote = { premium: bigint; max_payout: bigint; spot: bigint; spot_timestamp: bigint };

export type Cover = {
  series: number;
  owner: string;
  notional: bigint;
  premium: bigint;
  max_payout: bigint;
  claimed: boolean;
};

export const readVault = (vault: string = CONTRACTS.vault) => simulate<VaultState>(vault, "state");
export const readSeriesCount = (vault: string = CONTRACTS.vault) => simulate<number>(vault, "series_count");
const addr = (a: string) => nativeToScVal(a, { type: "address" });
export const readShares = (provider: string) => simulate<bigint>(CONTRACTS.vault, "shares", addr(provider));
export const readMaxWithdrawShares = (provider: string) => simulate<bigint>(CONTRACTS.vault, "max_withdraw_shares", addr(provider));
export const readPreviewWithdraw = (shares: bigint) => simulate<bigint>(CONTRACTS.vault, "preview_withdraw", i128(shares));
/** Simulates a settlement call without signing: resolves when it would succeed, rejects with the contract's reason. */
export const precheck = (method: "fix" | "void", series: number, vault: string = CONTRACTS.vault) => simulate<unknown>(vault, method, u32(series));
export const readSeries = (id: number, vault: string = CONTRACTS.vault) => simulate<Series>(vault, "series", u32(id));
export const readCover = (id: number, vault: string = CONTRACTS.vault) => simulate<Cover>(vault, "cover", u32(id));
export const readQuote = (series: number, notional: bigint) =>
  simulate<Quote>(CONTRACTS.vault, "quote", u32(series), i128(notional));
export const readPriceAt = (oracle: string, symbol: string, timestamp: number) =>
  simulate<PriceData | undefined>(oracle, "price", otherAsset(symbol), u64(timestamp));
/** The oracle's latest record for an asset (Reflector `lastprice(asset) -> Option<PriceData>`). */
export const readLastPrice = (oracle: string, symbol: string) =>
  simulate<PriceData | undefined>(oracle, "lastprice", otherAsset(symbol));
