# Context

Verified facts about everything this project depends on. Each entry says how it was verified, so no session has to re-derive it or trust training data. Read before touching an integration.

## Platforms and environments

| Name | Kind | ID | Endpoint | Explorer | Verified |
| --- | --- | --- | --- | --- | --- |
| Stellar testnet | Chain | Passphrase `Test SDF Network ; September 2015`, Protocol 30 | RPC via `stellar --network testnet`; Horizon `https://horizon-testnet.stellar.org` | stellar.expert/explorer/testnet | 2026-12-14, CLI invocations |
| Weir vault (testnet, current) | Contract | `CDG3WF7JTGEAPCOHP55WYETQJK6QBDC5SLR4UPQQJXE74RNAFUQF525O` (WASM sha256 `e53074a4…`, matches the code fetched from the chain) | `deployments/testnet.json` | stellar.expert/explorer/testnet/contract/CDG3WF7JTGEAPCOHP55WYETQJK6QBDC5SLR4UPQQJXE74RNAFUQF525O | 2026-12-18, E-017 |
| Weir vault v1 (testnet, retired) | Contract | `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK` (WASM sha256 `e83873dc5a50fc68…`); sells no cover (1 stroop free), its open covers settle there | `deployments/testnet.json` → `retired`, `round_trip.vault` | stellar.expert/explorer/testnet/contract/CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK | 2026-12-18, E-017 |
| Vercel | Hosting | Project `weir` | Production: `https://weir-omega.vercel.app` | Vercel dashboard | 2026-12-14, E-001 |

Testnet resets: Stellar's network docs say no more resets are scheduled for 2026, none has been announced for 2027, and resets are announced at least two weeks ahead (read 2026-12-12, re-read 2026-12-16). Every cited transaction is still captured in `docs/evidence/`.

## SDKs and tools

| Package / tool | Pinned version | Calls we use | Verified in |
| --- | --- | --- | --- |
| Stellar CLI | 30.0.1 | `contract invoke … --send=no` for reads; `keys generate --fund`; `tx new change-trust`, `tx new path-payment-strict-send` | `stellar --version`; E-003 |
| `soroban-sdk` | =30.0.0 | `#[contract]`, `#[contractimpl]`, `#[contracterror]`, `#[contractevent]` + `.publish(&env)`, `__constructor`, `token::TokenClient::{transfer(from: &Address, to: impl Into<MuxedAddress>, amount: &i128), balance}`, storage `instance()` / `persistent()` with `extend_ttl(threshold, extend_to)`; tests: `Env::register(contract, args)`, `register_stellar_asset_contract_v2`, `StellarAssetClient::mint`, `mock_all_auths` | Source in `~/.cargo/registry/src/*/soroban-sdk-30.0.0/src` (`token.rs`, `events.rs`, `env.rs`, `storage.rs`), read 2026-12-14 |
| `@stellar/stellar-sdk` | 17.5.0 | `rpc.Server` (`simulateTransaction`, `prepareTransaction`, `sendTransaction`, `getTransaction`, `getAccount`), `TransactionBuilder.fromXdr` / `tx.toXdr()` (the `XDR` spellings are deprecated since 17.0), `Contract.call`, `nativeToScVal`, `scValToNative`, `Operation.changeTrust`, `Operation.pathPaymentStrictSend` | `node_modules/@stellar/stellar-sdk/lib/esm/**/*.d.ts`, read 2026-12-14 |
| `@creit.tech/stellar-wallets-kit` | 2.8.0 | `StellarWalletsKit.init({ modules, network })`, `refreshSupportedWallets`, `setWallet`, `fetchAddress`, `signTransaction(xdr, { networkPassphrase, address })`, `disconnect`; modules `varial`, `xbull`, `albedo`, `lobstr`, `hana`, `rabet` | `node_modules/@creit.tech/stellar-wallets-kit/esm/sdk/kit.d.ts`, read 2026-12-14 |

## Contracts we call (testnet)

| Name | Address | Source of address | Interface | Verified how |
| --- | --- | --- | --- | --- |
| Reflector fiat FX oracle | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` | developers.stellar.org oracle providers page | Contract version 7. `base` = USD, `decimals` = 14, `resolution` = 300 s; assets EUR GBP CHF CAD MXN ARS BRL THB XAU. Signatures (from `stellar contract info interface`): `lastprice(asset: Asset) -> Option<PriceData>`, `price(asset: Asset, timestamp: u64) -> Option<PriceData>`, `prices(asset: Asset, records: u32) -> Option<Vec<PriceData>>`, `decimals() -> u32`, `resolution() -> u32`; `Asset = Stellar(Address) \| Other(Symbol)`, `PriceData { price: i128, timestamp: u64 }`. `fee_config` is set (a fee token, 2000000000), but simulated reads of the calls above needed no payment or auth. EUR feed `expires` 1829064507 (about Dec 2027). `history_retention_period` 86400 | Invoked 2026-12-12 and 2026-12-14 |
| Reflector fiat FX oracle (mainnet, comparison only) | `CBKGPWGKSKZF52CFHMTRR23TBWTPMRDIYZ4O2P5VS65BMHYH4DXMCJZC` | Same page | Same interface | Read-only simulation, 2026-12-14 (E-002) |
| Reflector CEX oracle | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` | Same page | Lists EURC; 300 s resolution | Invoked 2026-12-12: 21 distinct EURC values over 1.7 h |
| Chainlink data feeds proxy | `CBUF6IADAWPWIDWRTHJNINKXHG2UTIQ6TU2F2HRAXWAI7OT3KJPKK6O4` | Chainlink feeds list for Stellar testnet | EURC/USD by `data_id`; `get_round` returns full round history | Invoked 2026-12-12. The full EURC `data_id` is to be copied from Chainlink's testnet feeds list into this row at integration |
| Circle USDC (Stellar Asset Contract) | `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA` | Circle docs and Stellar docs agree; issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5` | SEP-41 token: `balance`, `transfer`; 7 decimals | `balance` returned 2375316329 after E-003 |
| Circle EURC (Stellar Asset Contract) | `CCUUDM434BMZMYWYDITHFXHDMIVTGGD6T2I5UKNX5BSLXLW7HVR4MCGZ` | Circle EURC page; issuer `GB3Q6QDZYTHWT7E5PVS3W7FUT5GVAFC5KSZFFLPU25GO7VTC3NM2ZTVO` | SEP-41 token | Horizon `/assets`, 2026-12-12 |

## Limits that shape the design

- Soroban per-transaction limits on testnet and mainnet: 400,000,000 instructions and 41,943,040 bytes of memory (ConfigSetting `contract_compute_v0`, read via RPC 2026-12-12).
- Fixed-point Black-76 pricing of a call spread fits easily: a throwaway spike before the build window used 2,717,552 instructions (0.68% of the limit) and 1.16 MB, with worst relative error 9.5e-5 against a floating-point reference over 20 cases. The spike is not in this repository; the pricing contract is written fresh. Overflow traps it found: the notional multiply needs a split multiply; the year fraction must be computed as `t * S / YEAR`; clamp N(x) for |x| > 10.

## Traps

- **A vault cannot be changed in place.** It has no upgrade function, so a contract fix means a new vault: move free liquidity with `max_withdraw_shares` then `withdraw` and `deposit`, recreate series by copying `series` terms, and register the old one as `retired` in `deployments/testnet.json` (the site, the receipt and `verify` read it from there). Verified 2026-12-18 (E-017).
- **`scripts/testnet-round-trip.sh` rewrites `round_trip` and `txs`** and writes into `docs/evidence/E-007`, which `verify` reads. Don't run it against the current vault without giving it its own evidence folder.
- **Series ids restart per vault.** v2's public series are 0 and 1; v1's were 4 and 1. Links use `coverHref` and `seriesAnchor`, never a hard-coded id.

- **Reflector can serve a stale value under a fresh timestamp.** On testnet, EUR held Friday's 1.0820 from Sunday 21:25 UTC to Monday 11:10 UTC with every slot timestamped, 15–23 bp away from mainnet (E-002). A timestamp check cannot detect this; a second-source comparison can.
- `price(asset, timestamp)` rounds the timestamp down to its 300 s slot; future or out-of-window timestamps return null.
- Reflector history reached back 21.25 hours on testnet (255 slots), less than the documented `history_retention_period` of 86,400 s. Fix within hours, not a day.
- `prices(asset, records)` caps near 20 records; 50 returns null.
- Soroban `ledger_timestamp` has whole-second resolution under Protocol 30.
- The EURC market price on the CEX oracle sat about 0.44% below the fiat EUR value on 2026-12-12, so a divergence limit between those two below about 0.5% would refuse every fixing. EURC (Reflector CEX) against Chainlink EURC diverged by median 0.091%, max 0.174% over 85 slots, growing with the age of the Chainlink round.
- Chainlink testnet EURC rounds are sparse: gaps of 5–24 hours.
- The documented Band (`CBRV5ZEQ…`) and DIA (`CAEDPEZ…`) testnet contracts returned "Contract not found" on 2026-12-12.
- Chainlink has no BRL feed on testnet, so BRL series have a single source.
- The public mainnet RPC rate-limits parallel reads (HTTP 429); read slowly.
- Circle's testnet faucet requires a reCAPTCHA; use the swap path (D-007).
- `stellar contract init` (CLI 30.0.1) scaffolds `soroban-sdk = "29"`, not 30; the workspace pins `=30.0.0` by hand.
- In soroban-sdk 30 the generated `try_*` client methods return typed contract errors only when the function returns `Result<_, Error>`; a function that panics with `panic_with_error!` surfaces as `soroban_sdk::Error`. Contract entry points return `Result`.
- soroban-sdk 30 cannot convert `Option<CustomStruct>` fields of a `#[contracttype]` to `ScVal` (compile error `TryFrom<&Option<…>>` not satisfied). Use an explicit enum (`GuardSetting::Off | Reflector(Guard)`) or plain fields.
- Live testnet fiat EUR repeats an identical value across consecutive slots at times: the longest live run over 73 slots on 2026-12-14 was 5 (25 minutes). A single repeat is not staleness.
- Reflector's exchange oracle `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` lists EURC as `Other("EURC")`, with 14 decimals, 300 s resolution and the same `price` / `lastprice` signatures as the fiat oracle.
- **A signed hash is not a successful transaction.** `stellar contract invoke` prints "Signing transaction: <hash>" before submission; confirm `SUCCESS` with RPC `getTransaction` before treating it as done (`scripts/testnet-round-trip.sh`).
- **Arguments that change between simulation and execution break authorization.** The buyer's auth entry pins the exact USDC transfer amount, so anything the contract computes from the ledger clock must not change within a few ledgers (D-012).
- `stellar contract invoke` can fail with `client error (Connect)` on this network; nothing is submitted, so it is safe to retry.
- Evenings (after the European close) testnet fiat EUR updates coarsely, and even mainnet held one EUR value for 8 slots on 2026-12-14 (E-008). Fixings belong in trading hours (D-006).
- **Freighter is now Varial** ("Varial, formerly Freighter", wallets kit 2.8.0 README); the kit exports `VarialModule` and an alias `FreighterModule`.
- The wallets kit pulls WalletConnect, Ledger, Trezor and viem; it is loaded only when a visitor opens the buy panel ("Cover this invoice") and only browser-wallet modules are initialised.
- Friendbot, Horizon testnet and the testnet RPC all send CORS headers for the app's origin (checked 2026-12-14).
- Albedo (albedo.link) ignores values set programmatically in its forms; automated tests must type into its fields. It confirms in two stages: "Confirm using <account>", then a password with its own "Confirm".
- `token::TokenClient::transfer` takes the recipient as `impl Into<MuxedAddress>`, so pass an owned `Address`; clippy flags a borrowed one.
- Share accounting with a virtual offset of 1,000 still let a 1,000 USDC donation cost a later 10 USDC depositor about 5%; an offset of 1,000,000 keeps the loss under 0.01% (vault test `donation_cannot_round_a_later_depositor_to_zero`).

- **Testnet RPC keeps contract events for about seven days.** On 2026-12-16 `getEvents` reported `oldestLedger` 6158712 against a latest of 6279671 (120,959 ledgers). Anything older, such as the vault's first settlements, is gone from RPC, so a page that links settlement transactions can't rely on it through judging.
- **stellar.expert keeps the vault's full event history.** `GET https://api.stellar.expert/explorer/testnet/contract/<id>/events?order=asc&limit=200` returns every event since deployment (22 on 2026-12-16), CORS open (`access-control-allow-origin: *`). A record carries `id`, `ts`, `topics` (already decoded strings: the event name, then its topic fields) and `bodyXdr` (an `ScVal` map; decode with `xdr.ScVal.fromXdr(body, "base64")`). It has no transaction hash: the part of `id` before the dash is the operation id, and Horizon `GET /operations/<id>` returns its `transaction_hash` (checked: `026843047383883777` → `f8818072…`, the first deposit). `/contract/<id>/history` is 404.
- **The vault's events carry what the pages need.** `series_voided` has `{reason}` (series 2: 18, Frozen); `series_fixed` has `{price, timestamp, payout_per_unit}`; `claimed` has `{amount, refund}` with the cover and owner as topics; `cover_bought` has the series and owner as topics and the cover id in its body. Decoded 2026-12-16.
- **Reflector keeps records for 24 hours** (`history_retention_period` 86400), so a void's reason can't be rebuilt from the oracle afterwards; the void event is the durable source.

## Environment

| Var | Purpose | Where to get it |
| --- | --- | --- |
| `VERCEL_OIDC_TOKEN` | Written by `vercel link` into `.env.local`; never committed | `vercel link` |
