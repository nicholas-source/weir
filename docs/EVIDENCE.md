# Evidence

Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

## Claims

Checked 2026-12-14 against live state (`npm run verify`: all checks passed; the ECB API re-read for C-2).

| # | Claim (verbatim or as it appears) | Appears in | Proof | Status | Checked |
| --- | --- | --- | --- | --- | --- |
| C-1 | FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move. | Repo description, first screen h1, README subtitle, form, video close | "Fully funded": a buy locks the full maximum payout in the same transaction (E-005, E-007 buy). "Neither side can move": the fixing is the oracle record for the expiry slot only, the same at any call time (E-006), equal to the oracle's own record (E-007, `npm run verify`). Break test: "the vault chose the oracle" — true, so the claim is about moving the price, not picking the source; the oracle and terms are fixed at creation and shown before purchase (D-003) | verified | 2026-12-14 |
| C-2 | In 2025 that same invoice cost $50,990 on 13 January and $59,185 on 17 September at the ECB's reference rates (1.0198 and 1.1837) | README, first screen ("by September") | ECB data API `EXR/D.USD.EUR.SP00.A`, both dates re-read 2026-12-14; €50,000 × rate | verified | 2026-12-14 |
| C-3 | FX providers sell forward contracts for this | README | Bibby Trading Places 2025, p3 ("using forward contracts to buy or sell currency at a fixed rate") | verified | 2026-12-14 |
| C-4 | On Stellar, no live product sells it onchain | README | Stellar ecosystem project list (957 projects) and saturation scan, 2026-12-12; GitHub scan since 2026-11-25, 2026-12-14: none. Lower bound: private repos are not visible | qualified: "as of 2026-12-14, on public sources" | 2026-12-14 |
| C-5 | Buying locks the cover's full maximum payout in the vault, in the same transaction | README, first screen ("locked the moment you buy") | E-005 tests; E-007 buy tx | verified | 2026-12-14 |
| C-6 | Liquidity providers cannot withdraw locked collateral; a buy the vault cannot fund in full is refused | README | E-004 property test; E-005 `a_buy_the_vault_cannot_fully_fund_is_refused` | verified | 2026-12-14 |
| C-7 | The contract reads the oracle's record for that exact five-minute slot, nothing else; it refuses a missing record, a frozen feed and a disagreeing second source; then the series is void and every premium is refunded | README | E-006 (11 settlement tests, mutation-checked); D-011 | verified | 2026-12-14 |
| C-8 | The round trip's five steps, amounts and transactions | README | E-007 (RPC records); `npm run verify` recomputes the payout | verified | 2026-12-14 |
| C-9 | A quote costs 3.6 million CPU instructions (0.91%) and a fix 8.1 million (2.0%) | README | E-007 (network simulation of the deployed WASM) | verified | 2026-12-14 |
| C-10 | Pricing within 2.7 × 10⁻¹¹ of a double-precision reference on 136 cases | README | E-005 | verified | 2026-12-14 |
| C-11 | Your €50,000 invoice, due Fri 15 Jan, costs at most $54,259 | First screen | Live quote on series 1 (re-read every five minutes): 50,000 × 1.0808 + premium; `npm run verify` prints the quote | qualified: "as long as EUR/USD fixes at or below 1.1008" is on the page beside it; the figure moves with the live premium | 2026-12-14 |
| C-12 | This one is real: bought, fixed and paid on testnet | First screen | E-007; the cover note reads cover 0 from the chain | verified | 2026-12-14 |
| C-13 | Volatility 6% (set by the vault from the 5.45% 90-day realised volatility of the ECB rate) | README, first screen | D-013 (64 ECB fixings, 2026-09-16 to 2026-12-14) | verified | 2026-12-14 |
| C-14 | Reflector's testnet fiat EUR held one value overnight and updates coarsely in the evening | README | E-002, E-008 | verified | 2026-12-14 |
| C-15 | 35 tests: vault invariants, pricing against the reference, settlement | README | CI `contracts` job; `cargo test` | verified | 2026-12-14 |
| C-16 | The refusal, on a real oracle fault: the vault refused series 2's fixing as Frozen; the series was voided and the premium refunded to the cover's owner | README | E-011 (frozen records, void and refund transactions, credited account) | verified | 2026-12-14 |
| C-17 | Buying cover locks the most it can pay, in the same transaction, in a USDC vault on Stellar | First screen ("How a cover holds"), vault page | E-005 (tests), E-007 and E-009 (locked rose by the maximum payout plus the premium in the buy transaction) | verified | 2026-12-16 |
| C-18 | Anyone can submit it; the payout goes only to the owner | First screen, cover page, ledger | E-011 (void and refund by a non-owner), E-013 (fix and payment by a non-owner; credited the owner) | verified | 2026-12-16 |
| C-19 | If the feed is frozen or a second source disagrees, the vault won't fix. The series is voided and every premium refunded | First screen, ledger | E-006 (frozen and diverging guard tests), E-011 (real frozen-feed refusal, premium refunded) | verified | 2026-12-16 |
| C-20 | On Mon 14 Dec, series 2 was refused because the oracle repeated one value for over an hour | First screen, ledger, cover 4 | The vault's `series_voided` event for series 2, reason 18 (E-011; read live from the event history) | verified | 2026-12-16 |
| C-21 | Whoever opens it sees this cover as the chain records it, every transaction linked | Cover page | The page reads the cover and its series from the vault contract and its transactions from the vault's event history (D-018); every hash links to the explorer | verified | 2026-12-16 |
| C-22 | Weir runs on Stellar testnet only. The contract is unaudited, and the vault's liquidity is seeded by this project | Footer, every page | Deployment on testnet only (CONTEXT); no audit was commissioned; E-010 (the project's 20,000 USDC deposit) | verified | 2026-12-16 |
| C-23 | Every figure about the vault, its series and its covers is read from the chain or the oracle, never typed in | Footer, every page | `src/lib/book.ts`, `src/lib/snapshot.ts`, `src/lib/chain.ts`: every such value is a contract simulation, a Reflector read or a vault event; build rule 1 | verified | 2026-12-16 |

## Proofs

| # | Date | Claim | Proof | Commit |
| --- | --- | --- | --- | --- |
| E-001 | 2026-12-14 | The app is deployed to production and reachable logged out; CI passes on `main` | [weir-omega.vercel.app](https://weir-omega.vercel.app) returned 200 with the thesis as the server-rendered h1; first-screen audit on the deployed URL: no FAIL lines. [CI run](https://github.com/nicholas-source/weir/actions/runs/49340905776): success | 71ac148 |
| E-002 | 2026-12-14 | Testnet Reflector fiat feed vs mainnet over a weekday: EUR tracks mainnet from 11:10 UTC; before that it served a stale value under fresh timestamps | `docs/evidence/E-002-reflector-fx-feed-2026-12-14.txt` | — |
| E-003 | 2026-12-13 | A new testnet account can get USDC without a faucet: Friendbot, a USDC trustline, then a path payment from XLM | Trustline tx `1ab1c7cae533153f54f3d3c14e2fc033ca0a1b61e005d0b3ea549f7b0586a14d` (ledger 6227384); swap tx `0e41a1a8c669432ca45147fa8c9b255e051c084a65589e32d515afe135cf790f` (ledger 6227386): 100 XLM → 237.5316329 USDC. Captures: `docs/evidence/E-003-*.json` | — |
| E-004 | 2026-12-14 | The vault mints shares for USDC deposits, refuses withdrawals that would touch locked collateral, and keeps `locked ≤ total` and `free = total − locked` across 64 random sequences of deposits, withdrawals, locks, unlocks and income | `cargo test` in `contracts/` (output below); CI job `contracts` | this commit |
| E-005 | 2026-12-14 | Pricing matches a double-precision Black-76 reference on 136 call- and put-spread cases (worst relative error 2.7e-11); series terms are validated and immutable; a buy locks the full maximum payout, takes the premium, and is refused when the vault cannot fund it, the premium exceeds the buyer's limit, the spot is stale or missing, or the sale has closed | `cargo test` in `contracts/`: 22 passed; reference table from `scripts/pricing-reference.py`. A buy costs 565,170 CPU instructions in the native test host (indicative; WASM figure pending deployment) | this commit |
| E-006 | 2026-12-14 | Fixing reads only the expiry record (the same result at expiry + 1 minute and + 11 hours, whatever the latest price); payouts are N × min(max(S − K, 0), C − K) (and the put mirror); a missing, frozen or diverging record is refused and the series can be voided with premiums refunded; a valid record cannot be voided; premiums become LP income only after the fixing | `cargo test` in `contracts/`: 33 passed (output below). Mutation check: removing the ceiling cap, disabling the frozen check or ignoring the guard each fails exactly one test | this commit |
| E-007 | 2026-12-14 | One real round trip on Stellar testnet: deposit, series on Reflector fiat EUR with an EURC guard, buy, fix from the expiry record, claim. Fixing 1.07539948 at 18:50 UTC against strike 1.0748: €10,000 × 0.00059948 = $5.9948402, paid exactly. Every transaction confirmed SUCCESS by the RPC. Network-simulated CPU: `quote` 3,641,454 instructions (0.91% of 400M), `fix` 8,089,913 (2.0%) | Vault `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK`; txs: deposit `f88180724ada6da5dae1791e6aa3ed9ebf378d559d3b2eb17dfb6fea0ad661ce`, create_series `80c848b6b8de72acc48019d846d6172cc5fa86e13590114fa36775ab1ba37eaa`, buy `1a061efaaaf1b5545db13b4b7257d15877c60bc1b3fbc51501ae8fc7b01dd7eb`, fix `53e84d008dea07def6141aa9cc8bb5dee35bdf04cba0aa792a3e6773ea555244`, claim `3eb01d6ea8be7d1f59a5c3b43aa718a2597376916cbd1a056c7d23598e513a52`. Captures (RPC and Horizon): `docs/evidence/E-007/`. Script: `scripts/testnet-round-trip.sh`; state: `deployments/testnet.json`. The first deployment's failed buy is kept in `docs/evidence/E-007/first-deployment/` (D-012) | this commit |
| E-008 | 2026-12-14 | Evening behaviour of testnet fiat EUR: in the 100 minutes before the fixing it alternated between two values in runs of 5–8 slots while staying within 0.0–0.9 bp of mainnet; mainnet itself held one value for 8 slots (17:40–18:15 UTC). The fixing was 0.3 bp from mainnet | `docs/evidence/E-008-eur-evening-testnet-vs-mainnet.txt` | — |
| E-009 | 2026-12-14 | A real browser wallet buys cover from the page: Albedo connects, gets test USDC through the page (Friendbot, then one transaction adding the trustline and swapping 113.8 XLM for 263 USDC), and buys €50,000 of cover on series 1 for 218.59 USDC; the vault's locked collateral rose by the full 1,000 USDC payout plus the premium; the page then shows the buyer's cover note read from the chain. Run twice against a local build (covers 1 and 2), then against production https://weir-omega.vercel.app with a fresh account (cover 3: fund `4011f427…`, buy `1e10fd82…`, no page errors) | Fund `3a870e23…`, buy `a966f561…` (cover 1, ledger 6251111); fund `152b0022…`, buy `739049fd…` (cover 2). Captures: `docs/evidence/E-009/`. Script: `scripts/e2e-wallet-buy.cjs` | this commit |
| E-010 | 2026-12-14 | Vault liquidity seeded by the project: the LP account swapped 8,000 test XLM for USDC and deposited 20,000 USDC, so the vault holds 21,000 USDC (room for 21 covers of €50,000) | swap `2c98c190…`, deposit `f3388b48…` (`docs/evidence/E-009/lp-*`) | — |
| E-011 | 2026-12-14 | **The refusal, on a real oracle fault.** Series 2 (EUR call 1.0749–1.0799, fixing 21:05 UTC, frozen check 12 slots, EURC guard 30 bp) sold cover 4 (€10,000, 5.2866820 USDC premium). Testnet Reflector EUR held the exact same value for all 13 slots from 20:05 to 21:05 UTC; `fix(2)` returned contract error #18 (Frozen). From the production page, a wallet that does not own the cover voided the series and claimed the refund; the 5.2866820 USDC went to the cover's owner, and the series' locked collateral fell to zero | create `d89d91d5…`, buy `6511cccb…`, void `d0a2515d…` (ledger 6251753), refund `cf4b58d3…` (ledger 6251761, credited `GDNS…OXZL`). Captures and the 13 records: `docs/evidence/E-011/`. Script: `scripts/e2e-ledger-settle.cjs` | this commit |
| E-012 | 2026-12-14 | A liquidity provider deposits 20 USDC from the production page and withdraws everything withdrawable, with a real wallet (Albedo); the vault view showed 3,655.74 USDC locked behind three open covers and only the free part withdrawable | deposit `75149966…`, withdraw `7847211f…` (`docs/evidence/E-012/`). Script: `scripts/e2e-vault-lp.cjs` | this commit |
| E-013 | 2026-12-16 | **A fix and a payout from the deployed page.** Series 3 (EUR call 1.0727–1.0777, fixing 11:25 UTC, frozen check 12 slots, EURC guard 50 bp, a test setting) sold cover 5 (€10,000, 6.1130471 USDC premium, by CLI). From the production page, a wallet that does not own the cover fixed the series from the Reflector record for 11:25 UTC (1.07329995) and paid the cover; 5.9994654 USDC went to the owner. At that slot EURC was 30.1 bp below fiat EUR, so the 30 bp public guard would have refused this fixing. One stroop (0.0000001 USDC) stays locked on series 3 after the payout: the fix rounds the amount owed up and the claim rounds down | create `128f779f…` (ledger 6279103), buy `bd751b39…` (6279106), fix `f8af4cbe…` (6279351), pay `6011b906…` (6279358, credited `GDNS…OXZL`). Captures, the 14 EUR records and the page after payment: `docs/evidence/E-013/`. Script: `scripts/e2e-ledger-settle.cjs` | this commit |

### E-002 summary

```text
testnet EUR: 76 samples Sun 21:25 → Mon 16:10 UTC, 21 changes; held 1.0820 until Mon 11:10, then moved every 15 min
mainnet EUR: 76 samples, 75 changes
testnet vs mainnet EUR: +15 to +23 bp while stale (Sun 21:25 → Mon 10:25), +0.7 to +2.8 bp from 11:25
testnet BRL: 66 changes; testnet MXN: 21 changes (static overnight)
method: price(asset, timestamp) every 15 minutes on the fiat oracle, testnet and mainnet, read-only simulation
```

### E-004 output

```text
test test::zero_and_negative_amounts_are_refused ... ok
test test::cannot_lock_more_than_free_assets ... ok
test test::cannot_withdraw_more_shares_than_owned ... ok
test test::first_deposit_mints_shares_and_moves_usdc ... ok
test test::deposit_then_full_withdraw_returns_everything ... ok
test test::locked_collateral_cannot_be_withdrawn ... ok
test test::donation_cannot_round_a_later_depositor_to_zero ... ok
test test::premium_income_raises_share_value_for_existing_providers ... ok
test test::locked_never_exceeds_total_and_withdrawals_never_touch_it ... ok
test result: ok. 9 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 6.53s
```

### E-006 output

```text
test test_cover::a_buy_the_vault_cannot_fully_fund_is_refused ... ok
test test_cover::a_premium_above_the_buyers_limit_is_refused ... ok
test test_cover::a_missing_expiry_record_voids_the_series ... ok
test test_cover::claims_wait_for_settlement ... ok
test test_cover::a_late_series_is_void_and_refunds_the_premium ... ok
test test_cover::a_valid_record_cannot_be_voided ... ok
test test_cover::fix_pays_the_difference_between_strike_and_fixing ... ok
test test_cover::fix_respects_the_window ... ok
test test_cover::premiums_become_lp_income_only_after_the_fixing ... ok
test test_cover::a_frozen_feed_is_refused_and_a_live_repeat_is_not ... ok
test test_cover::payout_is_capped_at_the_ceiling_and_zero_below_the_strike ... ok
test test_cover::the_fixing_ignores_the_latest_price_and_the_moment_of_the_call ... ok
test test_cover::the_guard_source_must_agree ... ok
test result: ok. 33 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 7.85s
```
