# State

_Last verified: 2026-12-14 17:12 UTC_

**Thesis:** FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.
**Milestone:** M0 · Rigged (checkpoint 2026-12-16 05:00 UTC) · **Deadline:** 2026-12-29 20:00 UTC
**Next action:** Check the Full Orbit builds gallery for another entry named Weir, then lock the design direction (PLAN, M0).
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

- The first screen is the starter: placeholder accent colour, default typeface, a placeholder `llms.txt`, and a 6-line headline at 375 px (audit warnings). Replaced at the design direction step.
- No contracts and no tests yet; `npm test` is added with the first test.

## Claims not yet verified

- C-1, the thesis: needs collateral locked at sale and a fixing from the expiry record (M2).

## Open questions

- Which pair leads the first screen: EUR on the fiat oracle (the real FX index; live on weekdays, stale overnight) or EURC on the CEX oracle with the Chainlink guard? Decide at the design direction step, with D-006 applied either way.
- The EURC divergence limit: calibrate from weekday data during M1.
