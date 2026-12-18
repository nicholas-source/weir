// Transactions the page sends on testnet: getting test USDC and buying cover. Each one is built
// here, signed in the visitor's wallet, submitted to the testnet RPC, and confirmed before the page
// reports success.
import {
  Asset,
  BASE_FEE,
  Contract,
  Operation,
  TransactionBuilder,
  nativeToScVal,
  rpc,
  scValToNative,
} from "@stellar/stellar-sdk";
import { explain } from "./errors";
import { CONTRACTS, NETWORK } from "./network";
import { sign } from "./wallet";

const server = new rpc.Server(NETWORK.rpcUrl);
const HORIZON = "https://horizon-testnet.stellar.org";
const USDC = new Asset("USDC", "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5");
const UNIT = 10_000_000;

export type Balances = { exists: boolean; xlm: number; usdc: number | null };

export async function balances(address: string): Promise<Balances> {
  const res = await fetch(`${HORIZON}/accounts/${address}`);
  if (res.status === 404) return { exists: false, xlm: 0, usdc: null };
  if (!res.ok) throw new Error(`Horizon returned ${res.status}`);
  const acct: { balances: { asset_type: string; asset_code?: string; asset_issuer?: string; balance: string }[] } = await res.json();
  const xlm = Number(acct.balances.find((b) => b.asset_type === "native")?.balance ?? 0);
  const line = acct.balances.find((b) => b.asset_code === USDC.getCode() && b.asset_issuer === USDC.getIssuer());
  return { exists: true, xlm, usdc: line ? Number(line.balance) : null };
}

/** Submits a signed transaction and waits for the network's verdict. Signing is not success. */
async function submit(signedXdr: string): Promise<{ hash: string; result?: unknown }> {
  const tx = TransactionBuilder.fromXdr(signedXdr, NETWORK.passphrase);
  const sent = await server.sendTransaction(tx);
  if (sent.status === "ERROR") throw new Error("The network rejected the transaction before it ran.");
  for (let i = 0; i < 30; i++) {
    const got = await server.getTransaction(sent.hash);
    if (got.status === rpc.Api.GetTransactionStatus.SUCCESS) {
      return { hash: sent.hash, result: got.returnValue ? scValToNative(got.returnValue) : undefined };
    }
    if (got.status === rpc.Api.GetTransactionStatus.FAILED) throw new Error(`The transaction failed on the network (${sent.hash.slice(0, 8)}…).`);
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`No verdict yet for ${sent.hash.slice(0, 8)}…; check it on the explorer before trying again.`);
}

/**
 * Test USDC in one signature. Friendbot funds a new account with test XLM; then a single
 * transaction adds the USDC trustline and swaps XLM for USDC on the testnet exchange (D-007).
 * The testnet exchange rate is not a market price.
 */
export async function getTestUsdc(address: string, usdcWanted: number): Promise<{ hash: string; usdc: number }> {
  let b = await balances(address);
  if (!b.exists) {
    const fb = await fetch(`https://friendbot.stellar.org/?addr=${address}`);
    if (!fb.ok) throw new Error("Friendbot couldn't fund this account. Try again in a minute.");
    b = await balances(address);
  }
  const paths = await fetch(
    `${HORIZON}/paths/strict-receive?source_assets=native&destination_asset_type=credit_alphanum4&destination_asset_code=USDC&destination_asset_issuer=${USDC.getIssuer()}&destination_amount=${usdcWanted}`,
  ).then((r) => r.json() as Promise<{ _embedded: { records: { source_amount: string }[] } }>);
  const cost = Number(paths._embedded.records[0]?.source_amount);
  if (!cost) throw new Error("The testnet exchange has no XLM→USDC route right now.");
  const send = Math.ceil(cost * 1.02 * UNIT) / UNIT;
  if (send > b.xlm - 5) throw new Error(`That needs about ${send.toFixed(0)} XLM; this account holds ${b.xlm.toFixed(0)}.`);
  const account = await server.getAccount(address);
  const builder = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase });
  if (b.usdc === null) builder.addOperation(Operation.changeTrust({ asset: USDC }));
  const tx = builder
    .addOperation(
      Operation.pathPaymentStrictSend({
        sendAsset: Asset.native(),
        sendAmount: send.toFixed(7),
        destination: address,
        destAsset: USDC,
        destMin: usdcWanted.toFixed(7),
        path: [],
      }),
    )
    .setTimeout(60)
    .build();
  try {
    const { hash } = await submit(await sign(tx.toXdr(), address));
    return { hash, usdc: (await balances(address)).usdc ?? 0 };
  } catch (e) {
    throw new Error(explain(e instanceof Error ? e.message : String(e)));
  }
}

/** Buys cover on a series, refusing a premium above `maxPremium` (USDC). Returns the cover id. */
export async function buyCover(
  address: string,
  series: number,
  notionalEur: number,
  maxPremium: number,
): Promise<{ hash: string; cover: number }> {
  const contract = new Contract(CONTRACTS.vault);
  const account = await server.getAccount(address);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(
      contract.call(
        "buy",
        nativeToScVal(address, { type: "address" }),
        nativeToScVal(series, { type: "u32" }),
        nativeToScVal(BigInt(Math.round(notionalEur)) * BigInt(UNIT), { type: "i128" }),
        nativeToScVal(BigInt(Math.ceil(maxPremium * UNIT)), { type: "i128" }),
      ),
    )
    .setTimeout(60)
    .build();
  try {
    // Simulation fills in the footprint, the resource fee and the buyer's authorization entries.
    const prepared = await server.prepareTransaction(tx);
    const { hash, result } = await submit(await sign(prepared.toXdr(), address));
    return { hash, cover: Number(result) };
  } catch (e) {
    throw new Error(explain(e instanceof Error ? e.message : String(e)));
  }
}

/** Calls a vault function from the connected wallet and returns its decoded result. */
async function invokeVault(vault: string, address: string, method: string, ...args: Parameters<Contract["call"]>[1][]): Promise<{ hash: string; result?: unknown }> {
  const account = await server.getAccount(address);
  const tx = new TransactionBuilder(account, { fee: BASE_FEE, networkPassphrase: NETWORK.passphrase })
    .addOperation(new Contract(vault).call(method, ...args))
    .setTimeout(60)
    .build();
  try {
    const prepared = await server.prepareTransaction(tx);
    return await submit(await sign(prepared.toXdr(), address));
  } catch (e) {
    throw new Error(explain(e instanceof Error ? e.message : String(e)));
  }
}

/** Fixes an expired series from its expiry record. Anyone may call it; the contract reads every price. */
export const fixSeries = (address: string, series: number, vault: string = CONTRACTS.vault) =>
  invokeVault(vault, address, "fix", nativeToScVal(series, { type: "u32" }));

/** Voids a series whose fixing is refused or late, so every premium can be refunded. */
export const voidSeries = (address: string, series: number, vault: string = CONTRACTS.vault) =>
  invokeVault(vault, address, "void", nativeToScVal(series, { type: "u32" }));

/** Pays a cover's payout, or its refund, to the cover's owner. Anyone may call it. */
export const claimCover = (address: string, cover: number, vault: string = CONTRACTS.vault) =>
  invokeVault(vault, address, "claim", nativeToScVal(cover, { type: "u32" }));

/** Deposits USDC into the vault and mints shares to the depositor. */
export const depositAssets = (address: string, usdc: number) =>
  invokeVault(CONTRACTS.vault, address, "deposit", nativeToScVal(address, { type: "address" }), nativeToScVal(BigInt(Math.round(usdc * UNIT)), { type: "i128" }));

/** Redeems shares for USDC; the vault refuses any part that is locked behind open cover. */
export const withdrawShares = (address: string, shares: bigint) =>
  invokeVault(CONTRACTS.vault, address, "withdraw", nativeToScVal(address, { type: "address" }), nativeToScVal(shares, { type: "i128" }));
