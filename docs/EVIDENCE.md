# Evidence

Every public claim, and the proof behind it. Proofs are append-only. Claims are re-checked against live state before anything is published.

## Claims

| # | Claim (verbatim) | Appears in | Proof | Status | Checked |
| --- | --- | --- | --- | --- | --- |
| C-1 | FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move. | Repo description, first screen h1, README subtitle (later), submission form, video close | — (needs M2: collateral locked at sale, fixing from the expiry record) | unverified | 2026-12-14 |

## Proofs

| # | Date | Claim | Proof | Commit |
| --- | --- | --- | --- | --- |
| E-001 | 2026-12-14 | The app is deployed to production and reachable logged out; CI passes on `main` | [weir-omega.vercel.app](https://weir-omega.vercel.app) returned 200 with the thesis as the server-rendered h1; first-screen audit on the deployed URL: no FAIL lines. [CI run](https://github.com/nicholas-source/weir/actions/runs/49340905776): success | 71ac148 |
| E-002 | 2026-12-14 | Testnet Reflector fiat feed vs mainnet over a weekday: EUR tracks mainnet from 11:10 UTC; before that it served a stale value under fresh timestamps | `docs/evidence/E-002-reflector-fx-feed-2026-12-14.txt` | — |
| E-003 | 2026-12-13 | A new testnet account can get USDC without a faucet: Friendbot, a USDC trustline, then a path payment from XLM | Trustline tx `1ab1c7cae533153f54f3d3c14e2fc033ca0a1b61e005d0b3ea549f7b0586a14d` (ledger 6227384); swap tx `0e41a1a8c669432ca45147fa8c9b255e051c084a65589e32d515afe135cf790f` (ledger 6227386): 100 XLM → 237.5316329 USDC. Captures: `docs/evidence/E-003-*.json` | — |
| E-004 | 2026-12-14 | The vault mints shares for USDC deposits, refuses withdrawals that would touch locked collateral, and keeps `locked ≤ total` and `free = total − locked` across 64 random sequences of deposits, withdrawals, locks, unlocks and income | `cargo test` in `contracts/` (output below); CI job `contracts` | this commit |
| E-005 | 2026-12-14 | Pricing matches a double-precision Black-76 reference on 136 call- and put-spread cases (worst relative error 2.7e-11); series terms are validated and immutable; a buy locks the full maximum payout, takes the premium, and is refused when the vault cannot fund it, the premium exceeds the buyer's limit, the spot is stale or missing, or the sale has closed | `cargo test` in `contracts/`: 22 passed; reference table from `scripts/pricing-reference.py`. A buy costs 565,170 CPU instructions in the native test host (indicative; WASM figure pending deployment) | this commit |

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
