# State

_Last verified: 2026-12-14 18:20 UTC at 17f0762_

**Thesis:** FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.
**Milestone:** M1 · Walking skeleton (checkpoint 2026-12-20 18:00 UTC); M0 closed 2026-12-14 · **Deadline:** 2026-12-29 20:00 UTC
**Next action:** Deploy to testnet and run one real round trip by script: deposit, a short-expiry series on real Reflector EUR, buy, fix from the expiry record, claim; record the WASM CPU cost of quote and fix (PLAN, M1).
**Blocked on:** nothing

## Works (verified this session)

| Capability | Verified by | Evidence |
| --- | --- | --- |
| The starter app builds, lints with zero warnings and typechecks | `npm run lint`, `npm run typecheck`, `npm run build` after a clean `npm ci` | this commit |
| Production deploy, reachable logged out, thesis in the server-rendered h1 | `curl` returned 200; first-screen audit on the deployed URL: no FAIL lines | E-001 |
| CI on `main`: web gate and contract gate | GitHub Actions on 17f0762: `gate` and `contracts` both success | E-001 |
| Vault contract: shares, locked collateral excluded from withdrawals, invariants over random sequences | `cargo test` in `contracts/` | E-004 |
| Pricing (136 reference cases, worst 2.7e-11), series validation, buy locks full max payout, refusal paths | `cargo test` in `contracts/` | E-005 |
| Fix, void and claim: expiry record only, capped payouts, frozen and guard checks, refunds | `cargo test` in `contracts/`: 33 passed; mutation check | E-006 |

## Deployed

| What | Network or environment | Address / URL | Last checked |
| --- | --- | --- | --- |
| Web app (starter screen, no product UI yet) | Vercel production | https://weir-omega.vercel.app | 2026-12-14 |
| Contracts | Stellar testnet | none yet | — |

## Broken or unverified

- The deployed first screen is still the starter: placeholder accent colour, default typeface, a placeholder `llms.txt`. The signed-off direction (D-009, D-010) replaces it once real vault data exists to render.
- Contracts are tested but not deployed to testnet yet.
- The EUR-versus-EURC divergence limit is not calibrated yet (one reading: about 9 bp). The web app has no tests yet; `npm test` is added with the first one.

## Claims not yet verified

- C-1, the thesis: needs collateral locked at sale and a fixing from the expiry record (M2).

## Open questions

- Which pair leads: the signed-off direction uses EUR on the fiat oracle (the FX index itself). A second source for its guard is still open; EURC (Reflector CEX, Chainlink) trades about 0.44% below fiat EUR, so the limit must be calibrated, not assumed.
- The EURC divergence limit: calibrate from weekday data during M1.
