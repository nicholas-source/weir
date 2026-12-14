# Plan

Build window: 2026-12-14 16:00 UTC → 2026-12-29 20:00 UTC
Started: 2026-12-14 16:42 UTC

Deadline source: the Stellar Hacks: Full Orbit page on DoraHacks ("The DoraHacks countdown is the official clock. Late submissions are not accepted."). Buffer: 10% of the window, capped at 24 hours. Freeze: 80% of the window, or 48 hours before the deadline, whichever is later. Checkpoints count from `Started:`.

| # | Milestone | When | Exit criteria (a stranger could check these) | Due | Status |
| --- | --- | --- | --- | --- | --- |
| M0 | Rigged | 10% | D-001 recorded; app deployed to production; build rules and docs in place; design direction locked before any product UI code: three directions rendered on real testnet data and chosen by screenshot, recorded in DECISIONS | 2026-12-16 05:00 UTC | done 2026-12-14 |
| M1 | Walking skeleton | 40% | On testnet, through the deployed app: the vault takes a USDC deposit, sells one cap with its collateral locked, and a fix reads the oracle record at expiry; the signature component renders that real position, chosen from three variants | 2026-12-20 18:00 UTC | in progress |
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
- [x] Design direction chosen — D-009
- [x] The fused first screen (D-009) rendered at 375 and 1440 px on real testnet data and signed off by screenshot — D-010

### M1 · Walking skeleton

- [x] Vault: USDC deposits mint shares; withdrawals are limited to free assets (total minus locked collateral); a public read for locked, total and share value — done when the contract gate is green and a property test holds `locked ≤ total` and `withdrawable = total − locked` across random deposit, lock and withdraw sequences — done: `contracts/vault`, 9 tests including 64 random sequences (E-004)
- [x] Series and buy: a series stores pair, oracle, guard, strike, ceiling and a slot-aligned expiry, immutable after creation; buying locks N × (C − K) and takes the premium into the vault; a buy that would lock more than the free assets is refused — done when unit tests cover both and the failure paths — done: `contracts/vault/src/cover.rs`, 9 tests (E-005)
- [x] Onchain pricing: Black-76 call and put spreads in fixed point, within 0.5% of a floating-point reference on at least 20 cases, inside the Soroban budget — done when the test table passes and the measured CPU is recorded in EVIDENCE. Accuracy done: 136 cases, worst 2.7e-11 (E-005). CPU on the deployed WASM: `quote` 3,641,454 instructions, 0.91% of the limit (E-007)
- [x] Fix, void and claim per D-003 against the Reflector `price(asset, timestamp)` interface — done when tests cover fixed, late (void), missing record (void) and diverging guard (void), and payouts match N × min(max(S − K, 0), C − K) — done: D-011, 11 settlement tests, each check confirmed by a mutation that makes its test fail (E-006)
- [x] Contract gate in CI (fmt, clippy with warnings denied, test, build) — done: CI job `contracts`, green on 17f0762
- [x] Deployed to testnet and one real round trip by script: deposit, create a short-expiry series, buy, fix from the real oracle record, claim — done when every transaction hash and its captured JSON are in EVIDENCE — done: E-007 (two contract faults found and fixed on the way, D-012)
- [ ] The app server-renders the live vault and the latest records; the signature component is built three ways on the real position and one is chosen by screenshot — server render done and deployed (`/` static, re-read every 5 minutes; audit: no FAIL lines); three variants built (section, staff, ribbon); choice pending

### M2 · Core claim

- Detailed at M1 close.

### M3 · UI pass

- Detailed at M2 close.

### M4 · Proof surface

- Detailed at M3 close.

## Cut list

Things deliberately not being built. Each entry links the DECISIONS entry that cut it.

- Mainnet deployment — D-004
