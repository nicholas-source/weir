# State

_Last verified: 2026-12-16 12:45 UTC at 2b83501_

**Thesis:** FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.
**Milestone:** M2 · Core claim (checkpoint 2026-12-24 12:50 UTC); M1 closed 2026-12-14 · **Deadline:** 2026-12-29 20:00 UTC
**Next action:** The UI pass on the new structure (critique and polish, the motion pass, the masked comparison against the best references), then the cold judges, the README pass (it still describes one page), and the timed run-of-show.
**Blocked on:** nothing

## Works (verified this session)

| Capability | Verified by | Evidence |
| --- | --- | --- |
| The starter app builds, lints with zero warnings and typechecks | `npm run lint`, `npm run typecheck`, `npm run build` after a clean `npm ci` | this commit |
| Production deploy, reachable logged out, thesis in the server-rendered h1 | `curl` returned 200; first-screen audit on the deployed URL: no FAIL lines | E-001 |
| CI on `main`: web gate and contract gate | GitHub Actions on 17f0762: `gate` and `contracts` both success | E-001 |
| Vault contract: shares, locked collateral excluded from withdrawals, invariants over random sequences | `cargo test` in `contracts/` | E-004 |
| Pricing (136 reference cases, worst 2.7e-11), series validation, buy locks full max payout, refusal paths | `cargo test` in `contracts/` | E-005 |
| Fix, void and claim: expiry record only, capped payouts, frozen and guard checks, refunds | `cargo test` in `contracts/`: 35 passed; mutation check | E-006 |
| **The site as a journey**: Buy cover, Your covers (`/covers`, `/cover/<id>`), Ledger, Vault, with the Weir mark and a live gauge-board footer; void reasons and settlement transactions from the vault's events | every route 200 in production; axe: no violations at 375 and 1440 px; first-screen audit: no FAIL lines | D-018, D-019 |
| **Fix and payout from the deployed page**: series 3 fixed from the 11:25 UTC record and cover 5 paid $5.9994654 to its owner, sent by a non-owner | `scripts/e2e-ledger-settle.cjs` against production | E-013 |
| **LP deposit and withdrawal from the deployed page** | `scripts/e2e-vault-lp.cjs` against production | E-012 |
| **The refusal from the deployed page**: series 2 refused as Frozen on a real oracle stall, voided, premium refunded to the owner by a non-owner | `scripts/e2e-ledger-settle.cjs` against production | E-011 |
| **Wallet buy from the deployed page** (Albedo, fresh account: test USDC, quote, buy, cover note from chain) | `scripts/e2e-wallet-buy.cjs` against production | E-009 |
| **Testnet round trip**: deposit, series, buy, fix from the real expiry record, claim of $5.9948402 | `scripts/testnet-round-trip.sh`, every tx SUCCESS | E-007 |

## Deployed

| What | Network or environment | Address / URL | Last checked |
| --- | --- | --- | --- |
| Web app: the ceiling, the weir scene and the cover note, from testnet | Vercel production | https://weir-omega.vercel.app | 2026-12-14 |
| Weir vault | Stellar testnet | `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK` | 2026-12-14 |

## Broken or unverified

- `src/lib/last-read.ts` is an unused starter file; its removal was left to the maintainer.
- The EUR-versus-EURC divergence limit is not calibrated yet (readings: about 9 bp on 2026-12-14, 30.1 bp at 11:25 UTC on 2026-12-16; series 3 used 50 bp, D-017).
- A fixed series keeps one stroop locked after its covers are paid (rounding, D-017). The web app has no tests yet; `npm test` is added with the first one.

## Claims not yet verified

- C-1, the thesis: needs collateral locked at sale and a fixing from the expiry record (M2).

## Open questions

- Which pair leads: the signed-off direction uses EUR on the fiat oracle (the FX index itself). A second source for its guard is still open; EURC (Reflector CEX, Chainlink) trades about 0.44% below fiat EUR, so the limit must be calibrated, not assumed.
- The EURC divergence limit: calibrate from weekday data during M1.
