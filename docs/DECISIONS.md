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

## D-009 · Design direction: the ceiling number over a weir scene, with a minted cover note as the receipt · 2026-12-14 · accepted

**Context:** Three directions were rendered on the same real testnet data (EUR/USD from the Reflector fiat oracle, including the overnight stale stretch) at 375 and 1440 px: A, a staff gauge on a dark river; B, a security-printed cover note on paper; C, a single "costs at most" number with the invoice-cost line.
**Decision:** C's structure in A's world, with B as the receipt.
- First screen: the maximum the invoice can cost, as one large number, with the thesis as the lede.
- The chart is a scene, not an instrument: invoice cost drawn as water rising against a weir wall whose crest is the ceiling. A's palette (deep river ground, crest red, foam) and its hatched stale state. A small staff scale on the chart's edge.
- After purchase, the cover is a note in B's material, made to look minted: a fine two-colour guilloché generated from the cover's terms, a microtext border carrying the cover's ID, and a seal stating the locked amount.
- Type: Bricolage Grotesque for the number and headings, Newsreader for reading text and the receipt; a monospace only for addresses and hashes.
- Provenance belongs to the object: each point on the water line opens its oracle record (slot time, value, contract).
- One wordmark: lower-case "weir".
**Alternatives:** A alone (an instrument as hero; the staff gauge duplicates the chart, and the condensed capitals over-shout a long thesis). B alone (a calm document as first screen; least distinctive). C alone (a pale card with a grotesque and a monospace reads as a generic finance dashboard).
**Consequences:** The fused first screen is rendered and signed off by screenshot before product UI code; the signature component is then built three ways on real data at M1.
**Evidence:** Specimens and screenshots kept in the private design folder.

## D-010 · The fused first screen and receipt are signed off · 2026-12-14 · accepted

**Context:** D-009 required the fused direction to be rendered on real data and signed off by screenshot before product UI code.
**Decision:** Signed off as rendered at 375 and 1440 px on 95 Reflector fiat EUR/USD records from testnet (to 17:20 UTC): the "costs at most" number with the condition sentence; the weir scene (water as invoice cost, hatched stale stretch, the crest as the ceiling, the band the vault pays, the spill); a keyboard-operable scrubber over every oracle record; and the minted cover note as the receipt (guilloché and note number from the terms hash, microtext border, a seal stating the locked amount, four states).
**Consequences:** Build-time refinements already noted: truncate the oracle address with a copy control; fit the scene header on one line on phones; animate the crest only where motion carries meaning. Scene labels stay at 12 px or larger at every width (the phone gets its own scene geometry, not a scaled drawing).
**Evidence:** Specimen and screenshots kept in the private design folder.

## D-011 · Settlement details: premiums stay locked until settlement, a frozen-feed check, and a Reflector-interface guard · 2026-12-14 · accepted · refines D-003

**Context:** Building `fix`, `void` and `claim` (D-003) raised three questions the earlier decision left open.
**Decision:**
1. **Premiums stay locked until the series settles.** Otherwise liquidity providers could withdraw them before a void and a refund could fail. At `fix` the premiums and the unused part of the maximum payouts are released, and only what covers can claim stays locked; at `void` the maximum payouts are released and the premiums stay locked for refunds.
2. **A frozen-feed check.** The fixing is refused when the expiry record equals each of the previous `max_unchanged_slots` records exactly. Calibration on testnet fiat EUR, 2026-12-14: over 73 live five-minute slots the longest run of identical values was 5 (25 minutes); the stale stretch lasted from Sunday 21:25 to Monday 11:10 UTC. EUR series use 12 slots (one hour). A divergence limit alone could not catch that stretch: it was 15–23 bp from mainnet, while fiat EUR and EURC normally differ by more than that.
3. **The guard is any Reflector-interface oracle** read at the same expiry slot (for EUR: EURC on Reflector's exchange oracle, which has the same interface, 14 decimals and 300-second resolution). The setting is an enum (`Off` or `Reflector`) so another source type can be added as a new variant.
**Alternatives:** Locking only the maximum payout (refunds could fail after LP withdrawals). Relying on the divergence limit alone (misses the observed failure). Building the Chainlink round-ID guard from D-003 now: its full EURC feed ID is not yet recorded and its rounds are 5–24 hours apart, so it is not built in this step; adding it is a separate decision.
**Consequences:** The divergence limit for EUR against EURC is set from recorded weekday data before the first public series; a reading on 2026-12-14 17:50 UTC was about 9 bp (fiat 1.07540, EURC 1.07440).
**Evidence:** E-006; `contracts/vault/src/cover.rs`.

## D-012 · Quotes are priced from the oracle record's timestamp; releasing zero collateral is allowed · 2026-12-14 · accepted · refines D-011

**Context:** The first testnet deployment (`CAVOCB4TJMHGNT75UIOF76QDG6BO6RGG4Q4M4PQY2D5ERXL4XJIUSK2J`) exposed two faults the unit tests could not, because their test host approves every authorization:
1. A buy failed onchain (tx `19a91f7e…`, ledger 6249623): the premium was computed from the ledger clock, so it fell slightly between the simulation the buyer signed (52,255,729) and execution a few ledgers later (52,193,361). The USDC transfer no longer matched the signed authorization (`Unauthorized function call … invalid_action`). No funds moved.
2. `fix` on a series with no covers failed with `InvalidAmount`: it tried to release zero collateral. `void` had the same fault.
**Decision:** Time to expiry is measured from the timestamp of the oracle record being priced, so a quote holds for the whole 300-second slot and what the buyer signs is what executes. Zero releases are skipped. Both behaviours have regression tests that fail on the old code.
**Consequences:** A buy that straddles a slot boundary between simulation and execution can still fail cleanly; the buyer re-quotes. The corrected contract is deployed at `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK`; the first deployment is archived in `deployments/testnet.json` and its liquidity was withdrawn (tx `f482d916…`).
**Evidence:** E-007.

## D-013 · The public EUR series, the first screen's data, and one theme · 2026-12-14 · accepted

**Context:** The first screen quotes a real series and shows a real cover (D-009, D-010).
**Decision:**
1. **Series 1** on vault `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK` (tx `3ffb8fc9…`): EUR call on Reflector fiat EUR, strike 1.0808 (spot 1.07540 + 0.5%, rounded to four places), ceiling 1.1008, fixing Fri 2027-01-15 14:00 UTC (a weekday in trading hours, D-006).
2. **Volatility 6%:** the 90-day realised volatility of the ECB EUR/USD reference rate was 5.45% (64 fixings, 2026-09-16 to 2026-12-14), rounded up to a whole percent as the vault's margin. It is the vault's setting, stated on the page, not a market-implied figure.
3. **Guard: EURC on Reflector's exchange oracle within 30 bp, provisional.** Live gaps between fiat EUR and EURC on 2026-12-14 were 9–13 bp; the stale weekend gap was 44 bp. Four readings are not a calibration; the limit is revisited with more weekday data before any public claim relies on it.
4. **The first screen** server-renders one cached snapshot, re-read every five minutes: the vault, series 1 and its live quote for EUR 50,000, 20 hours of oracle records, and cover 0 from the round trip as the receipt.
5. **One theme**, a night river with a paper receipt, not the system light/dark switch.
6. **Buying is a copyable CLI command** until the wallet flow ships (M2): a real path, not a disabled button.
**Evidence:** E-007 (`create_series_public` capture); the ECB series is in the private research folder and re-fetchable from the ECB data API (`EXR/D.USD.EUR.SP00.A`).

## D-014 · The signature is the section scene, fused with the other two variants · 2026-12-14 · accepted

**Context:** M1 asked for the signature component three ways on the real position. Three variants were rendered on the live first screen at 375 and 1440 px: A, the river in section (water against the weir, the crest at the ceiling, the spill); B, a staff gauge at the weir's face with a tide trace; C, the rate as a ribbon with the protected band as a corridor. The maintainer asked for the art director's choice.
**Decision:** A, because it is the only one that is a weir, so the name, the mechanism and the hero number (sitting on the crest) agree, and it stays legible at 375 px. Taken from C: a faint dollar scale behind the history. Taken from B: a level line across the river at the selected record, so scrubbing visibly moves the water. On phones the scene now follows the number, inside the first screen (top at 327 px of 812).
**Alternatives:** B: the board dominates and reads as a ruler on phones; its end labels clipped. C: its scale showed the strike cost ($54,040) beside a hero that includes the premium ($54,259), and it is closest to a generic trading chart.
**Evidence:** Screenshots in the private design folder; the lab route (`/lab/signature/[variant]`, development only, 404 in production) still renders all three.

## D-015 · Not doing after the M1 benchmark · 2026-12-14 · accepted

- **Measurable advantage now:** no honest baseline is sourced yet (a bank FX forward's lead time and credit requirements need a primary source). Revisit at M4 rather than invent one.
- **Keyboard order on desktop** (the scrubber comes before "Lock this ceiling" because the DOM follows the phone layout): low visibility, and the keyboard reaches both.
- **Masked comparison and cold judges:** scheduled for the M3 UI pass, after the M2 interface changes.

## D-016 · Wallets through the Stellar Wallets Kit with our own picker; test USDC in one signature · 2026-12-14 · accepted

**Context:** M2 needs buying from a browser wallet. The kit supports every major Stellar wallet but ships its own modal (a recognisable kit look) and heavy optional dependencies.
**Decision:** Use `@creit.tech/stellar-wallets-kit` 2.8.0 for connection and signing only, loaded when the visitor clicks "Lock this ceiling", with browser-wallet modules only (Varial, formerly Freighter; xBull; Albedo; LOBSTR; Hana; Rabet). The picker, balances, quote and steps are our own UI. Test USDC takes one signature: Friendbot funds a new account, then one transaction adds the USDC trustline and swaps XLM for USDC (D-007). The buyer's premium limit is the live quote plus 0.5% headroom, covering a change of oracle slot between quote and execution (D-012). The CLI command stays available for visitors without a wallet.
**Alternatives:** `@stellar/freighter-api` alone (lighter, but excludes xBull, LOBSTR and web wallets); the kit's built-in modal (fast, but its default look).
**Consequences:** Automated end-to-end tests use Albedo, a web wallet, so no extension is needed (`scripts/e2e-wallet-buy.cjs`). The project seeded the vault with 20,000 more USDC (E-010), disclosed in the README's limits.
**Evidence:** E-009, E-010.

## D-017 · Series 3 used a 50 bp guard; the rounding dust is left as it is · 2026-12-16 · accepted

**Context:** The successful fix from the page (E-013) needed a series expiring during a live stretch of testnet EUR. At creation EURC sat 24 bp below fiat EUR; at the 11:25 UTC fixing it sat 30.1 bp below.
**Decision:** Series 3 used the round-trip guard of 50 bp, labelled on the page ("guarded by EURC within 50 BP") and in EVIDENCE as a test setting. The public guard stays 30 bp provisional (D-013) until calibrated; this reading is one more data point that 30 bp is tight on testnet. The one stroop left locked on a fixed series (owed rounded up at fix, paid rounded down at claim) is kept: it errs towards over-collateralisation, and fixing it means redeploying the vault.
**Alternatives:** 30 bp on series 3 (the fixing would have been refused as Diverged, a second refusal rather than the missing payout); a contract change to release the dust (a redeploy for 0.0000001 USDC per series).
**Evidence:** E-013.

## D-018 · The site follows the journey: buy, your covers, ledger, vault · 2026-12-16 · accepted

**Context:** A walk through the live site as a first-time visitor found one long page (4,733 px on a phone) with no navigation: the buyer met the settlement ledger before their own note, a buyer had nowhere to come back to, no cover had its own address, the ledger listed test series above the one on sale, and a voided series did not say why.
**Decision:** Four places in a shared header: Buy cover (the first screen, the note, and how a cover holds, with live figures), Your covers (find covers by wallet or pasted address; every cover listed), Ledger (series grouped by what they need: settling, on sale, settled; test series labelled), Vault (the liquidity view and what is locked behind which series). Every cover has a server-rendered page, `/cover/<id>`, with its note and its life on testnet, step by step, each step linked to its transaction. Void reasons come from the vault's own `series_voided` event; transaction hashes from the vault's event history on stellar.expert, mapped through Horizon (CONTEXT). If the indexer is unreachable, the pages still render from contract reads, without transaction links. Paid and owed amounts round down to the cent, never up.
**Alternatives:** Keep one page with anchors (shorter to build, but no address for a cover and no place to return to); read events from RPC only (gone after about seven days, inside the judging window); store transaction hashes in the repo (would not cover settlements sent by anyone else).
**Evidence:** Screenshots at 375 and 1440 px of every route; axe 4.14.1: no violations on any route at either width; first-screen audit: no FAIL lines; the liquidity provider's deposit and withdrawal on the new vault page with a real wallet (local production build, 2026-12-16).

## D-019 · The mark is a weir in section; the footer is the page's tailwater · 2026-12-16 · accepted

**Context:** The site used the framework's default favicon and had no mark beyond the text wordmark; the footer was one line of small monospace. The maintainer asked for a logo and a footer with character.
**Decision:** The mark is the weir in section, as on the first screen: water held below the crest, the crest in the product's orange, the spill beyond. It ships as `src/app/icon.svg`, a 16/32/48 `favicon.ico` and a 180 px `apple-icon.png`, and in the header lockup beside "weir" (the crest now carries the orange the wordmark's dash used to). The footer opens with one line that runs at water level, crosses the crest and drops to a lower level, the page's tailwater; under it a gauge board of four live readings, each with its source (the latest EUR/USD record, the vault's total and locked, covers sold and settled, the ledger), the links to use and to check, and the limits.
**Alternatives:** Three marks were drawn and rendered at 16, 32, 64 and 180 px on dark and light tab bars (`docs/media/mark-options.png`). A monogram "w" with the crest dash was the crispest at 16 px but read as a terminal cursor and said nothing about the product; a level-and-wall abstraction read as a text-alignment icon. The chosen mark fuses the section's subject with the monogram's economy: fewer, bolder shapes, the crest flush on the wall (`docs/media/mark-final.png`). For the footer, an oversized wordmark was rejected as a common pattern that carries no information.
**Evidence:** axe 4.14.1: no violations on any route at 375 and 1440 px; first-screen audit: no FAIL lines, tap targets clean.
