#!/usr/bin/env node
// Verify Weir on Stellar testnet without trusting the README: no wallet, no keys.
//
//   npm run verify
//
// Reads the vault, the public series and the paid round-trip cover by simulating read-only
// contract calls, then recomputes the cover's payout from the Reflector oracle's own record for
// the expiry slot (live while the oracle keeps it, then from the fix transaction's trace) and checks
// it matches what the vault paid.
import { readFileSync } from "node:fs";
import { Account, BASE_FEE, Contract, TransactionBuilder, humanizeEvents, nativeToScVal, rpc, scValToNative, xdr } from "@stellar/stellar-sdk";

const deployment = JSON.parse(readFileSync(new URL("../deployments/testnet.json", import.meta.url), "utf8"));
const RPC = "https://soroban-testnet.stellar.org";
const PASSPHRASE = "Test SDF Network ; September 2015";
const FIAT_ORACLE = "CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W";
const server = new rpc.Server(RPC);
const WAD = 10n ** 18n;

async function read(contract, method, ...args) {
  // Simulation needs a source account but never signs; any existing account works.
  const tx = new TransactionBuilder(new Account(deployment.admin, "0"), { fee: BASE_FEE, networkPassphrase: PASSPHRASE })
    .addOperation(new Contract(contract).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (rpc.Api.isSimulationError(sim)) throw new Error(`${method}: ${sim.error}`);
  return scValToNative(sim.result.retval);
}

const u32 = (n) => nativeToScVal(n, { type: "u32" });
const u64 = (n) => nativeToScVal(BigInt(n), { type: "u64" });
const eur = xdr.ScVal.scvVec([xdr.ScVal.scvSymbol("Other"), xdr.ScVal.scvSymbol("EUR")]);
const usdc = (v) => `${(Number(v) / 1e7).toFixed(7)} USDC`;
const px = (v) => (Number(v) / 1e14).toFixed(8);
const utc = (t) => new Date(Number(t) * 1000).toISOString().replace(".000Z", "Z");
let failed = 0;
const check = (ok, text) => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${text}`);
  if (!ok) failed++;
};

const vault = deployment.vault;
console.log(`Weir on Stellar testnet · vault ${vault}\n`);

const state = await read(vault, "state");
console.log(`Vault: ${usdc(state.total_assets)} total, ${usdc(state.locked)} locked, ${usdc(state.free_assets)} free`);
check(state.locked <= state.total_assets, "locked collateral never exceeds the vault's assets");
check(state.free_assets === state.total_assets - state.locked, "free assets = total − locked");

// The round trip ran in the vault named beside it, which may be a retired one.
const rtVault = deployment.round_trip.vault;
const coverId = deployment.round_trip.cover;
if (rtVault !== vault) console.log(`\nThe round trip ran in the retired vault ${rtVault}.`);
const cover = await read(rtVault, "cover", u32(coverId));
const series = await read(rtVault, "series", u32(cover.series));
const t = series.terms;
console.log(`\nCover ${coverId} on series ${cover.series}: ${Number(cover.notional) / 1e7} EUR, strike ${px(t.strike)}, ceiling ${px(t.bound)}, expiry ${utc(t.expiry)}`);
console.log(`Status ${series.status[0]}, fixing ${px(series.fixing_price)} at ${utc(series.fixing_timestamp)}, claimed ${cover.claimed}`);
check(cover.max_payout === (cover.notional * (t.bound - t.strike)) / 10n ** 14n, "the cover's maximum payout is notional × (ceiling − strike)");

// The oracle's own record for the expiry slot, read independently of the vault.
const record = await read(FIAT_ORACLE, "price", eur, u64(t.expiry));
if (!record) {
  // Reflector keeps about 21 hours of history, so after that the record is read from the network's
  // own trace of the fix transaction: every call the vault made to the oracle and what it returned.
  console.log("\nThe oracle no longer holds the expiry record (Reflector keeps about 21 hours of history),");
  console.log("so it is read from the fix transaction's trace, as the network recorded it.");
  const fixHash = deployment.txs.fix;
  const traced = JSON.parse(readFileSync(new URL(`../docs/evidence/E-007/fix-${fixHash.slice(0, 8)}.rpc.json`, import.meta.url), "utf8"));
  check(traced.txHash === fixHash && traced.status === "SUCCESS", `the saved trace is of the fix transaction ${fixHash.slice(0, 12)}…, which succeeded`);
  const onLedger = await fetch(`https://horizon-testnet.stellar.org/transactions/${fixHash}`).then((r) => r.json());
  check(onLedger.successful === true && onLedger.ledger === traced.ledger, `Horizon confirms that transaction succeeded in ledger ${traced.ledger}`);
  const events = humanizeEvents(traced.diagnosticEventsXdr.map((e) => xdr.DiagnosticEvent.fromXdr(e, "base64")));
  const ret = events.find((e) => e.contractId === FIAT_ORACLE && e.topics[0] === "fn_return" && e.topics[1] === "price" && e.data?.timestamp === t.expiry);
  if (!ret) check(false, "the trace holds the oracle's answer for the expiry slot");
  else {
    console.log(`Reflector fiat EUR answered the vault, for ${utc(ret.data.timestamp)}: ${px(ret.data.price)}`);
    check(ret.data.price === series.fixing_price && ret.data.timestamp === series.fixing_timestamp, "the vault's fixing is the oracle's record for the expiry slot");
  }
} else {
  console.log(`\nReflector fiat EUR record for ${utc(record.timestamp)}: ${px(record.price)}`);
  check(record.price === series.fixing_price && record.timestamp === series.fixing_timestamp, "the vault's fixing is the oracle's record for the expiry slot");
}
const S = series.fixing_price;
const perUnit = ((S > t.bound ? t.bound : S) - t.strike) * 10_000n; // 14 → 18 decimals
const expected = perUnit > 0n ? (cover.notional * perUnit) / WAD : 0n;
console.log(`Payout from the formula: notional × (min(fixing, ceiling) − strike) = ${usdc(expected)}`);
check(series.payout_per_unit === (perUnit > 0n ? perUnit : 0n), "the vault's payout per unit matches the formula");
console.log(`Paid to the buyer: see the claim transaction in docs/evidence/E-007 (${deployment.txs.claim.slice(0, 12)}…)`);

const pub = deployment.public_series.id;
const live = await read(vault, "series", u32(pub));
const quote = await read(vault, "quote", u32(pub), nativeToScVal(50_000n * 10_000_000n, { type: "i128" }));
console.log(`\nPublic series ${pub}: strike ${px(live.terms.strike)}, ceiling ${px(live.terms.bound)}, fixing ${utc(live.terms.expiry)}`);
console.log(`Live quote for EUR 50,000: premium ${usdc(quote.premium)}, most it pays ${usdc(quote.max_payout)}, spot ${px(quote.spot)} at ${utc(quote.spot_timestamp)}`);
check(quote.max_payout === 1_000n * 10_000_000n, "EUR 50,000 between 1.0808 and 1.1008 can pay at most 1,000 USDC");

console.log(failed ? `\n${failed} check(s) failed.` : "\nAll checks passed.");
process.exit(failed ? 1 : 0);
