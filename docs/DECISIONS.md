# Decisions

Append-only. To change a decision, add a new entry that supersedes it.

## D-001 · Build Weir, an onchain FX rate cap for stablecoin payers · 2026-12-14 · accepted

**Context:** Stellar Hacks: Full Orbit is judged on working product (30), innovation (25), market fit (25) and code quality (20). Stellar's strengths are cross-border stablecoin payments and onchain fiat FX rates (Reflector).
**Decision:** Build a capped FX option (a call or put spread on a fiat pair), cash-settled in USDC from an LP vault, priced onchain, and fixed from an oracle record at expiry under a guard that refuses stale or diverging prices.
**Alternatives:** A pay-per-token payment channel for model inference: a crowded category, and it needs a paid model key for anyone cloning the repo. A borrowing product against tokenized funds: several live products already exist, and the price feeds it needs are mainnet-only.
**Consequences:** The product depends on Reflector's fiat and CEX feeds and on Circle's testnet USDC. The payout is capped (a spread, not a plain call), so the vault can lock the full maximum payout at sale.
**Evidence:** E-002 (feed behaviour), E-003 (USDC route), CONTEXT.md (contracts and the pricing spike).

## D-002 · The name is Weir · 2026-12-14 · accepted

**Context:** A name that collides inside the category or the event can sink an entry.
**Decision:** Weir. A weir holds water to a set level, and anything above that level spills over; a rate cap does the same for the payer's cost.
**Alternatives:** Plimsoll (already a Stellar protocol), Lintel (crowded with unrelated live apps).
**Consequences:** No npm package is published as `weir` (that name is taken by an unrelated web framework); a scoped name is used if one ships.
**Evidence:** Searches on 2026-12-12 and 2026-12-14: GitHub (`gh search repos weir`: an archived generative-art library and a database proxy, both unrelated), npm (`weir` 0.0.5, unrelated), CoinGecko (no WEIR token), the Stellar ecosystem project list (no match), the web for FX, stablecoin and fintech products (none). The Full Orbit builds gallery is still to be checked (PLAN, M0).

## D-003 · Expiry fixing: anyone may fix within 12 hours; otherwise the series is void and premiums are refunded · 2026-12-14 · accepted

**Context:** Reflector keeps about 21 hours of history (255 slots of 300 s observed on testnet, 2026-12-12), and an oracle can fail at expiry. The claim "paid at a price neither side can move" rules out any party choosing the price or the moment.
**Decision:**
1. Expiry is a multiple of 300 s, so there is exactly one expiry record. The series stores its oracle, asset and guard source at creation; none can change.
2. `fix(series)` is permissionless from expiry until expiry + 12 h. The contract reads the oracle itself; for a Chainlink guard the caller supplies only a round ID, accepted only if it is the last round at or before expiry.
3. The guard requires the record to exist with `timestamp == expiry`; when a second source is configured, the two must agree within the series' divergence limit (calibrated from recorded data during the build and published).
4. Fixed: payout = N × min(max(S − K, 0), C − K) for a call spread, mirrored for a put spread.
5. If the guard fails, or nobody fixes by expiry + 12 h, anyone may call `void(series)`: every buyer reclaims the full premium, and the locked collateral returns to the vault.
**Alternatives:** The next available price (a different price, and choosing the slot is a choice the claim rules out); paying the maximum (charges LPs for an oracle failure); keeping the premium (charges buyers for it).
**Consequences:** Protection can end in a refund rather than a payout if the oracle fails at expiry; this is a stated limit. A keeper run by the project calls `fix` at every expiry, and anyone else can too.
**Evidence:** CONTEXT.md, Reflector history and retention; E-002.

## D-004 · Testnet only; no mainnet deployment · 2026-12-14 · accepted

**Context:** The maintainer chose not to spend funds on mainnet. The rules accept testnet or mainnet.
**Decision:** Every contract, position and payout runs on Stellar testnet. The README says so in its limits.
**Consequences:** LP liquidity is seeded by the project and disclosed. Testnet feed behaviour (E-002) is a constraint: fixings happen on weekdays inside trading hours, and the guard compares two sources.

## D-005 · Stack: Next.js app at the repository root, Soroban contracts in a Cargo workspace under `contracts/` · 2026-12-14 · accepted

**Context:** One builder, one deploy, one CI.
**Decision:** Next.js 16.5.1 (App Router, server-rendered first screen) on Vercel; Soroban contracts in Rust with `soroban-sdk` 30.0.0; the Stellar JavaScript SDK for reads and transactions. Versions are pinned in AGENTS.md.
**Consequences:** CI gains the contract gate (fmt, clippy, test, build) with the first contract.

## D-006 · Fixings only on weekdays inside trading hours; the second-source guard is required · 2026-12-14 · accepted

**Context:** The weekday feed check (E-002) found that testnet Reflector served Friday's EUR value (1.0820) under fresh timestamps from Sunday 21:25 UTC to Monday 11:10 UTC, 15–23 basis points away from mainnet; from 11:10 UTC it tracked mainnet within 0.7–2.8 basis points. A timestamp check alone cannot detect that.
**Decision:** Series expiries are set on weekdays within European and US trading hours, never on weekends or market holidays (25–26 December included). Where a second source exists, the divergence guard is mandatory.
**Consequences:** The refusal path is shown on a real, observed failure mode, not a simulated one.
**Evidence:** E-002.

## D-007 · Test USDC for visitors comes from an onchain swap, not a faucet · 2026-12-14 · accepted

**Context:** Circle's testnet faucet sits behind a reCAPTCHA, so a script or an in-app button cannot use it.
**Decision:** The app offers a "get test USDC" path: Friendbot funds the account with XLM, the account adds a USDC trustline, and a path payment swaps XLM for USDC on the testnet exchange. Circle's faucet is linked as a fallback. The testnet exchange rate is not a market price, and the app says so.
**Evidence:** E-003.

## D-008 · Keep the name Weir after the build-window search · 2026-12-14 · accepted

**Context:** D-002 left the Full Orbit builds gallery to check once submissions opened.
**Decision:** Keep Weir.
**Evidence (2026-12-14, 17:15 UTC):** The gallery lists 48 builds but is private ("Submissions are set private by the hackathon organizer"), so entry names cannot be read. GitHub repositories named weir created since 2026-11-25: none use Stellar or Soroban. The closest in category are a stop-order program on Solana (Valorian0108/weir) and a tranche vault on Cardano (figazainc/weir); the rest are unrelated (a model gateway, a Wayland status bar, a hydraulics study, a trading-signal compiler, a payment-events pipeline, an agent-safety tool). `weir stellar` and `weir soroban`: no repositories. CoinGecko: no WEIR token.
**Consequences:** Two DeFi projects on other chains share the name, so the README and the first screen always pair it with what it does on Stellar ("FX protection for stablecoin invoices"). Revisit only if a Stellar project named Weir appears.
