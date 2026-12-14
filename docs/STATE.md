# State

_Last verified: 2026-12-14 17:12 UTC_

**Thesis:** FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.
**Milestone:** M1 · Walking skeleton (checkpoint 2026-12-20 18:00 UTC); M0 closed 2026-12-14 · **Deadline:** 2026-12-29 20:00 UTC
**Next action:** The vault contract: shares, free versus locked assets, and the invariant property test (PLAN, M1).
**Blocked on:** nothing

## Works (verified this session)

| Capability | Verified by | Evidence |
| --- | --- | --- |
| The starter app builds, lints with zero warnings and typechecks | `npm run lint`, `npm run typecheck`, `npm run build` after a clean `npm ci` | this commit |
| Production deploy, reachable logged out, thesis in the server-rendered h1 | `curl` returned 200; first-screen audit on the deployed URL: no FAIL lines | E-001 |
| CI on `main` | GitHub Actions run 49340905776: success | E-001 |

## Deployed

| What | Network or environment | Address / URL | Last checked |
| --- | --- | --- | --- |
| Web app (starter screen, no product UI yet) | Vercel production | https://weir-omega.vercel.app | 2026-12-14 |
| Contracts | Stellar testnet | none yet | — |

## Broken or unverified

- The deployed first screen is still the starter: placeholder accent colour, default typeface, a placeholder `llms.txt`. The signed-off direction (D-009, D-010) replaces it once real vault data exists to render.
- No contracts and no tests yet; `npm test` is added with the first test.

## Claims not yet verified

- C-1, the thesis: needs collateral locked at sale and a fixing from the expiry record (M2).

## Open questions

- Which pair leads: the signed-off direction uses EUR on the fiat oracle (the FX index itself). A second source for its guard is still open; EURC (Reflector CEX, Chainlink) trades about 0.44% below fiat EUR, so the limit must be calibrated, not assumed.
- The EURC divergence limit: calibrate from weekday data during M1.
