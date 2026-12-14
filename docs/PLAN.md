# Plan

Build window: 2026-12-14 16:00 UTC → 2026-12-29 20:00 UTC
Started: 2026-12-14 16:42 UTC

Deadline source: the Stellar Hacks: Full Orbit page on DoraHacks ("The DoraHacks countdown is the official clock. Late submissions are not accepted."). Buffer: 10% of the window, capped at 24 hours. Freeze: 80% of the window, or 48 hours before the deadline, whichever is later. Checkpoints count from `Started:`.

| # | Milestone | When | Exit criteria (a stranger could check these) | Due | Status |
| --- | --- | --- | --- | --- | --- |
| M0 | Rigged | 10% | D-001 recorded; app deployed to production; build rules and docs in place; design direction locked before any product UI code: three directions rendered on real testnet data and chosen by screenshot, recorded in DECISIONS | 2026-12-16 05:00 UTC | done 2026-12-14 |
| M1 | Walking skeleton | 40% | On testnet, through the deployed app: the vault takes a USDC deposit, sells one cap with its collateral locked, and a fix reads the oracle record at expiry; the signature component renders that real position, chosen from three variants | 2026-12-20 18:00 UTC | done 2026-12-14, with one deviation: the round trip ran by script (E-007), not through the app; app-driven deposit and buy moved to M2 |
| M2 | Core claim | 65% | The thesis end to end with real data: quote, buy, fix and pay out; and the refusal path: a stale or diverging price is refused onchain, the series is voided, and the premium comes back | 2026-12-24 12:50 UTC | in progress |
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
- [x] The app server-renders the live vault and the latest records; the signature component is built three ways on the real position and one is chosen by screenshot — server render done and deployed (`/` static, re-read every 5 minutes; audit: no FAIL lines); three variants built; section chosen and fused (D-014)

### M2 · Core claim

Benchmark at M1 close (2026-12-14, dad64c1): rubric 1, evidence 1, differentiation 2, integration 3, resilience 2, advantage 0, demo 1, first screen 2, problem 1, completeness 1, onboarding 2. Top finding: the README is still the framework's placeholder.

- [x] README as the proof surface: thesis, live link, contract IDs, the round trip's transactions with explorer links, how to run the web app, the contracts and the round-trip script, and the limits — done when a clean clone runs from the README alone and every link resolves from a private window — done: README with the round trip's transactions, `npm run verify` (keyless), run steps and limits; links checked 200
- [x] Claims table: C-1 verified or qualified against E-007, and every factual sentence on the first screen has a row — done when no public sentence lacks a `verified` or `qualified` row — done: C-1 to C-15
- [x] The pain on the first screen: one sourced line from the ECB 2025 series, linked — done when it renders above the fold at 375 and 1440 px — done: scene still in the first phone screen (top 377 px)
- [x] The stale state explained where it appears: a stale latest record says a fixing on it would be refused — done when the page shows it on a real stale record — done: shown on the 19:45 UTC record, 2026-12-14
- [x] Wallet path: connect a Stellar wallet, get test USDC (Friendbot, trustline, swap; D-007), buy cover on series 1 from the page with the live quote as the premium limit, and see the buyer's own funded cover note — done when a buy from the deployed page confirms on testnet and its note renders from the chain — done: E-009 (Albedo; covers 1 and 2 locally, cover 3 from the deployed page)
- [ ] Settlement from the page: anyone can fix or void an expired series and claim a cover, with the contract's refusal reason shown in words — done when a fix, a void and a claim each confirm from the deployed page — void and claim (refund) confirmed from production (E-011); a successful fix from the page waits for a live feed in trading hours
- [x] The refusal, onchain and public: a short-expiry series whose fixing is refused by the guard, voided, and the premium refunded, all on testnet, disclosed as a series configured to demonstrate the refusal — done when its transactions are in EVIDENCE and the page links them — done, with a real refusal rather than a configured one: testnet EUR froze for over an hour and the vault refused series 2's fixing as Frozen; voided and refunded from the production page (E-011)
- [x] Vault view: deposit and withdraw, total, locked and free assets, and share value, read live — done when a deposit and a withdrawal confirm from the deployed page — done: E-012
- [ ] Run-of-show draft (docs/RUNOFSHOW.md) with a short-expiry series so buy → fix → claim and the refusal fit the demo — done when a timed cold run is recorded

### M3 · UI pass

- Detailed at M2 close.

### M4 · Proof surface

- Detailed at M3 close.

## Cut list

Things deliberately not being built. Each entry links the DECISIONS entry that cut it.

- Mainnet deployment — D-004
