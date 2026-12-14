# Plan

Build window: 2026-12-14 16:00 UTC → 2026-12-29 20:00 UTC
Started: 2026-12-14 16:42 UTC

Deadline source: the Stellar Hacks: Full Orbit page on DoraHacks ("The DoraHacks countdown is the official clock. Late submissions are not accepted."). Buffer: 10% of the window, capped at 24 hours. Freeze: 80% of the window, or 48 hours before the deadline, whichever is later. Checkpoints count from `Started:`.

| # | Milestone | When | Exit criteria (a stranger could check these) | Due | Status |
| --- | --- | --- | --- | --- | --- |
| M0 | Rigged | 10% | D-001 recorded; app deployed to production; build rules and docs in place; design direction locked before any product UI code: three directions rendered on real testnet data and chosen by screenshot, recorded in DECISIONS | 2026-12-16 05:00 UTC | in progress |
| M1 | Walking skeleton | 40% | On testnet, through the deployed app: the vault takes a USDC deposit, sells one cap with its collateral locked, and a fix reads the oracle record at expiry; the signature component renders that real position, chosen from three variants | 2026-12-20 18:00 UTC | |
| M2 | Core claim | 65% | The thesis end to end with real data: quote, buy, fix and pay out; and the refusal path: a stale or diverging price is refused onchain, the series is voided, and the premium comes back | 2026-12-24 12:50 UTC | |
| M3 | UI pass | 75% | Design critique and polish findings fixed; motion pass done; `scripts/ui-audit.mjs` shows no FAIL lines on the deployed app; first screen beats the best reference with names hidden | 2026-12-26 01:10 UTC | |
| M4 | Proof surface | freeze | README proof section; every public claim has a verified row in the claims table; demo video recorded on the finished UI; benchmark run | 2026-12-27 20:00 UTC | |
| M5 | Submitted | when preflight passes; deadline − buffer at the latest | Form submitted with the verbatim thesis; preflight passed from a phone on cellular | 2026-12-28 20:00 UTC at the latest | |

## Work items (sprint profile)

### M0 · Rigged

- [x] Public repository with CI (lint, typecheck, build, secrets scan) — done: E-001
- [x] App deployed to production and reachable logged out — done: E-001
- [x] Build rules in `AGENTS.md`; STATE, PLAN, DECISIONS, EVIDENCE and CONTEXT in `docs/` — done when a fresh session can answer what this is, what's true, what's next and what's decided from the repo alone
- [x] Weekday oracle feed check (testnet vs mainnet) — done: E-002
- [x] Check the Full Orbit builds gallery for another entry named Weir — done: D-008 (gallery private; no Stellar project named Weir)
- [ ] Design direction locked — done when three directions are rendered at 375 and 1440 px on real testnet data, one is chosen by screenshot, and the choice and the alternatives are recorded in DECISIONS

### M1 · Walking skeleton

- Detailed at M0 close. Scope: vault deposit and withdraw, series creation, buy with collateral lock, fix at expiry, the signature component on a real position.

### M2 · Core claim

- Detailed at M1 close.

### M3 · UI pass

- Detailed at M2 close.

### M4 · Proof surface

- Detailed at M3 close.

## Cut list

Things deliberately not being built. Each entry links the DECISIONS entry that cut it.

- Mainnet deployment — D-004
