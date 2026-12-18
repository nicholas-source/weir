# Decisions

The engineering and design decisions behind Weir, numbered in the order they were made. A decision is never edited; a later one refines or supersedes it. Numbers missing from this list were planning notes.

## D-001 · Build an onchain FX rate cap for stablecoin payers · 2026-12-14

**Context:** Stellar's strengths are cross-border stablecoin payments and onchain fiat FX rates (Reflector). A business paid in dollars that owes euros carries the exchange-rate risk until the invoice is due.
**Decision:** Build a capped FX option (a call or put spread on a fiat pair), cash-settled in USDC from a liquidity-provider vault, priced onchain, and fixed from an oracle record at expiry under a guard that refuses stale or diverging prices.
**Consequences:** The product depends on Reflector's fiat and exchange feeds and on Circle's testnet USDC. The payout is capped (a spread, not a plain call), so the vault can lock the full maximum payout at sale.
**Evidence:** E-002 (feed behaviour), E-003 (USDC route), CONTEXT.md (contracts and the pricing spike).

## D-002 · The name is Weir · 2026-12-14

**Decision:** Weir. A weir holds water to a set level, and anything above that level spills over; a rate cap does the same for the payer's cost.
**Consequences:** No npm package is published as `weir` (that name is taken by an unrelated framework); a scoped name is used if one ships.

## D-003 · Expiry fixing: anyone may fix within 12 hours; otherwise the series is void and premiums are refunded · 2026-12-14

**Context:** Reflector keeps about 21 hours of history (255 slots of 300 s observed on testnet, 2026-12-12), and an oracle can fail at expiry. "Paid at a price neither side can move" rules out any party choosing the price or the moment.
**Decision:**
1. Expiry is a multiple of 300 s, so there is exactly one expiry record. The series stores its oracle, asset and guard source at creation; none can change.
2. `fix(series)` is permissionless from expiry until expiry + 12 h. The contract reads the oracle itself.
3. The guard requires the record to exist with `timestamp == expiry`; when a second source is configured, the two must agree within the series' divergence limit.
4. Fixed: payout = N × min(max(S − K, 0), C − K) for a call spread, mirrored for a put spread.
5. If the guard fails, or nobody fixes by expiry + 12 h, anyone may call `void(series)`: every buyer reclaims the full premium, and the locked collateral returns to the vault.
**Alternatives:** The next available price (a different price, and choosing the slot is a choice the claim rules out); paying the maximum (charges liquidity providers for an oracle failure); keeping the premium (charges buyers for it).
**Consequences:** Protection can end in a refund rather than a payout if the oracle fails at expiry; this is a stated limit.
**Evidence:** CONTEXT.md, Reflector history and retention; E-002.

## D-004 · Testnet only; no mainnet deployment · 2026-12-14

**Decision:** Every contract, position and payout runs on Stellar testnet. The README says so in its limits.
**Consequences:** Liquidity is seeded by the project and disclosed. Testnet feed behaviour (E-002) is a constraint: fixings happen on weekdays inside trading hours, and the guard compares two sources.

## D-005 · Stack: Next.js app at the repository root, Soroban contracts in a Cargo workspace under `contracts/` · 2026-12-14

**Decision:** Next.js 16.5.1 (App Router, server-rendered pages) on Vercel; Soroban contracts in Rust with `soroban-sdk` 30.0.0; the Stellar JavaScript SDK for reads and transactions. Versions are pinned exactly in `package.json` and `contracts/Cargo.toml`.
**Consequences:** CI runs a web gate (lint, typecheck, build) and a contract gate (fmt, clippy, test, build) on every push.

## D-006 · Fixings only on weekdays inside trading hours; the second-source guard is required · 2026-12-14

**Context:** A weekday feed check (E-002) found that testnet Reflector served Friday's EUR value (1.0820) under fresh timestamps from Sunday 21:25 UTC to Monday 11:10 UTC, 15–23 basis points away from mainnet; from 11:10 UTC it tracked mainnet within 0.7–2.8 basis points. A timestamp check alone cannot detect that.
**Decision:** Series expiries are set on weekdays within European and US trading hours, never on weekends or market holidays. Where a second source exists, the divergence guard is mandatory.
**Evidence:** E-002.

## D-007 · Test USDC for visitors comes from an onchain swap, not a faucet · 2026-12-14

**Context:** Circle's testnet faucet sits behind a reCAPTCHA, so a script or an in-app button cannot use it.
**Decision:** The app offers a "get test USDC" path: Friendbot funds the account with XLM, the account adds a USDC trustline, and a path payment swaps XLM for USDC on the testnet exchange. The testnet exchange rate is not a market price, and the app says so.
**Evidence:** E-003.

## D-009 · Design direction: the ceiling number over a weir scene, with a minted cover note as the receipt · 2026-12-14

**Context:** Three directions were rendered on the same real testnet data at 375 and 1440 px: a staff gauge on a dark river; a security-printed cover note on paper; a single "costs at most" number with the invoice-cost line.
**Decision:** The number's structure in the river's world, with the note as the receipt.
- First screen: the maximum the invoice can cost, as one large number, with the thesis as the lede.
- The chart is a scene: invoice cost drawn as water rising against a weir wall whose crest is the ceiling, with a hatched stale state.
- After purchase, the cover is a note made to look minted: a guilloché generated from the cover's terms, a microtext border carrying the cover's ID, and a seal stating what the vault locked, owes or paid.
- Type: Bricolage Grotesque for the number and headings, Newsreader for reading text and the note; a monospace only for addresses and hashes.
- Every value says where it came from.
**Alternatives:** The gauge alone (an instrument as hero, duplicating the chart); the note alone (a calm document as first screen, least distinctive); the number alone on a pale card (reads as a generic finance dashboard).

## D-010 · The first screen and the note are rendered on real data before product code · 2026-12-14

**Decision:** The first screen and the note were rendered at 375 and 1440 px on 95 Reflector fiat EUR/USD records from testnet and accepted by screenshot before product code: the "costs at most" number with its condition; the weir scene; a keyboard-operable scrubber over every oracle record; the cover note in four states.
**Consequences:** Scene labels stay at 12 px or larger at every width; the phone gets its own scene geometry, not a scaled drawing.

## D-011 · Settlement details: premiums stay locked until settlement, a frozen-feed check, and a Reflector-interface guard · 2026-12-14 · refines D-003

**Decision:**
1. **Premiums stay locked until the series settles.** Otherwise liquidity providers could withdraw them before a void and a refund could fail. At `fix` the premiums and the unused part of the maximum payouts are released, and only what covers can claim stays locked; at `void` the maximum payouts are released and the premiums stay locked for refunds.
2. **A frozen-feed check.** The fixing is refused when the expiry record equals each of the previous `max_unchanged_slots` records exactly. Calibration on testnet fiat EUR, 2026-12-14: over 73 live five-minute slots the longest run of identical values was 5 (25 minutes); the stale stretch lasted from Sunday 21:25 to Monday 11:10 UTC. EUR series use 12 slots (one hour). A divergence limit alone could not catch that stretch.
3. **The guard is any Reflector-interface oracle** read at the same expiry slot (for EUR: EURC on Reflector's exchange oracle). The setting is an enum (`Off` or `Reflector`) so another source type can be added as a new variant.
**Alternatives:** Locking only the maximum payout (refunds could fail after withdrawals); relying on the divergence limit alone (misses the observed failure); a Chainlink round-ID guard (its EURC rounds are 5–24 hours apart).
**Evidence:** E-006; `contracts/vault/src/cover.rs`.

## D-012 · Quotes are priced from the oracle record's timestamp; releasing zero collateral is allowed · 2026-12-14 · refines D-011

**Context:** The first testnet deployment (`CAVOCB4TJMHGNT75UIOF76QDG6BO6RGG4Q4M4PQY2D5ERXL4XJIUSK2J`) exposed two faults the unit tests could not, because their test host approves every authorization:
1. A buy failed onchain (tx `19a91f7e…`, ledger 6249623): the premium was computed from the ledger clock, so it fell slightly between the simulation the buyer signed (52,255,729) and execution a few ledgers later (52,193,361). The USDC transfer no longer matched the signed authorization. No funds moved.
2. `fix` on a series with no covers failed with `InvalidAmount`: it tried to release zero collateral. `void` had the same fault.
**Decision:** Time to expiry is measured from the timestamp of the oracle record being priced, so a quote holds for the whole 300-second slot and what the buyer signs is what executes. Zero releases are skipped. Both behaviours have regression tests that fail on the old code.
**Consequences:** A buy that straddles a slot boundary between simulation and execution can still fail cleanly; the buyer re-quotes. The corrected contract is deployed at `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK`; the first deployment is archived in `deployments/testnet.json` and its liquidity was withdrawn (tx `f482d916…`).
**Evidence:** E-007.

## D-013 · The public EUR series · 2026-12-14

**Decision:**
1. **Series 1** on the vault (tx `3ffb8fc9…`): EUR call on Reflector fiat EUR, strike 1.0808 (spot 1.07540 + 0.5%, rounded to four places), ceiling 1.1008, fixing Fri 2027-01-15 14:00 UTC (a weekday in trading hours, D-006).
2. **Volatility 6%:** the 90-day realised volatility of the ECB EUR/USD reference rate was 5.45% (64 fixings, 2026-09-16 to 2026-12-14), rounded up to a whole percent as the vault's margin. It is the vault's setting, stated on the page, not a market-implied figure. Re-fetchable from the ECB data API (`EXR/D.USD.EUR.SP00.A`).
3. **Guard: EURC on Reflector's exchange oracle within 30 bp, provisional.** Live gaps between fiat EUR and EURC on 2026-12-14 were 9–13 bp; the stale weekend gap was 44 bp. A few readings are not a calibration; the limit is revisited with more weekday data.
4. **Pages are server-rendered from cached chain reads**, so every value is in the first HTML: the quote and oracle history every five minutes, the vault's book every minute.
5. **One theme**, a night river with a paper note, not the system light/dark switch.
**Evidence:** E-007 (`create_series_public` capture).

## D-014 · The signature is the section scene · 2026-12-14

**Context:** The chart was built three ways on the real position: the river in section (water against the weir, the crest at the ceiling, the spill); a staff gauge at the weir's face with a tide trace; the rate as a ribbon with the protected band as a corridor.
**Decision:** The section, because it is the only one that is a weir, so the name, the mechanism and the number (sitting on the crest) agree, and it stays legible at 375 px. Taken from the ribbon: a faint dollar scale behind the history. Taken from the gauge: a level line across the river at the selected record, so scrubbing visibly moves the water.
**Alternatives:** The gauge dominated and read as a ruler on phones; the ribbon was closest to a generic trading chart.
**Evidence:** The development-only route `/lab/signature/[variant]` (404 in production) renders all three.

## D-016 · Wallets through the Stellar Wallets Kit with our own picker; test USDC in one signature · 2026-12-14

**Context:** Buying needs a browser wallet. The kit supports every major Stellar wallet but ships its own modal and heavy optional dependencies.
**Decision:** Use `@creit.tech/stellar-wallets-kit` 2.8.0 for connection and signing only, loaded on demand, with browser-wallet modules only (Varial, formerly Freighter; xBull; Albedo; LOBSTR; Hana; Rabet). The picker, balances, quote and steps are our own UI. Test USDC takes one signature (D-007). The buyer's premium limit is the live quote plus 0.5% headroom, covering a change of oracle slot between quote and execution (D-012). A CLI command stays available for visitors without a wallet.
**Alternatives:** `@stellar/freighter-api` alone (lighter, but excludes xBull, LOBSTR and web wallets); the kit's built-in modal.
**Consequences:** End-to-end tests use Albedo, a web wallet, so no extension is needed (`scripts/e2e-wallet-buy.cjs`). The project seeded the vault with 20,000 more USDC (E-010), disclosed in the README's limits.
**Evidence:** E-009, E-010.

## D-017 · Series 3 used a 50 bp guard; the rounding dust is left as it is · 2026-12-16

**Context:** A fix and payout from the page (E-013) needed a series expiring during a live stretch of testnet EUR. At creation EURC sat 24 bp below fiat EUR; at the 11:25 UTC fixing it sat 30.1 bp below.
**Decision:** Series 3 used a 50 bp guard, labelled on the page as a test series. The public guard stays 30 bp provisional (D-013) until calibrated; this reading is one more data point that 30 bp is tight on testnet. The one stroop left locked on a fixed series (owed rounded up at fix, paid rounded down at claim) is kept: it errs towards over-collateralisation, and removing it means redeploying the vault.
**Alternatives:** 30 bp on series 3 (the fixing would have been refused as Diverged); a contract change to release the dust (a redeploy for 0.0000001 USDC per series).
**Evidence:** E-013.

## D-018 · The site follows the journey: buy, your covers, ledger, vault · 2026-12-16

**Context:** The app was one long page with no navigation: a buyer met the settlement ledger before their own note, had nowhere to come back to, no cover had its own address, test series were listed above the one on sale, and a voided series did not say why.
**Decision:** Four places in a shared header: Buy cover (the first screen, the note, and how a cover holds, with live figures), Your covers (find covers by wallet or pasted address; every cover listed), Ledger (series grouped by what they need: settling, on sale, settled; test series labelled), Vault (the liquidity view and what is locked behind which series). Every cover has a server-rendered page, `/cover/<id>`, with its note and its life on testnet, each step linked to its transaction. Void reasons come from the vault's own `series_voided` event; transaction hashes from the vault's event history on stellar.expert, mapped through Horizon (CONTEXT). If the indexer is unreachable, the pages still render from contract reads, without transaction links. Paid and owed amounts round down to the cent, never up.
**Alternatives:** One page with anchors (no address for a cover, no place to return to); events from RPC only (testnet RPC keeps about seven days); transaction hashes stored in the repo (would not cover settlements sent by anyone else).
**Evidence:** axe 4.14.1: no violations on any route at 375 and 1440 px; a liquidity provider's deposit and withdrawal on the vault page with a real wallet.

## D-019 · The mark is a weir in section; the footer is the page's tailwater · 2026-12-16

**Decision:** The mark is the weir in section, as on the first screen: water held below the crest, the crest in orange, the spill beyond. It ships as `src/app/icon.svg`, a 16/32/48 `favicon.ico` and a 180 px `apple-icon.png`, and leads the header beside "weir". The footer opens with one line that runs at water level, crosses the crest and drops to a lower level, the page's tailwater; under it a gauge board of four live readings, each with its source (the latest EUR/USD record, the vault's total and locked, covers sold and settled, the ledger), the links to use and to check, and the limits.
**Alternatives:** Three marks were rendered at 16, 32, 64 and 180 px on dark and light tab bars (`docs/media/mark-options.png`). A monogram "w" was crispest at 16 px but read as a terminal cursor and said nothing about the product; a level-and-wall abstraction read as a text-alignment icon. The chosen mark keeps the section's subject with the monogram's economy (`docs/media/mark-final.png`).

## D-020 · The interface speaks to the invoice payer first · 2026-12-16

**Context:** A design review of the live site found the visuals specific to the product, but the ledger and notes led with options-desk terms ("call", "30 bp", "guarded by EURC"), the main button and the panel it opened used different words, the buy panel could not be closed or its wallet switched, a phone visitor met the buy button about 1,200 px below the number, and the vault page gave a liquidity provider nothing to decide with.
**Decision:** One verb, "Cover this invoice", on the button, the panel and the phone shortcut. Every series and cover leads with when it pays ("Pays if EUR/USD fixes above 1.0808, up to 1.1008") and keeps the spread, the second source and the limit in a small label after it. The buy panel has Cancel and Switch wallet. On phones a second "Cover this invoice" button sits under the number and opens the same panel. "Your covers" offers the last account connected on this device (a public address kept in the browser, never a key). The vault page says what a provider earns, risks and can withdraw, totals what settled series took and paid, and lists deposits and withdrawals with their transactions. Headings balance and prose avoids one-word last lines; selection and caret take the palette; wallet icons ship with the app.
**Evidence:** The detector reports no findings on any page at 390 and 1440 px; axe 4.14.1 reports no violations on any page, including with the buy panel open.

## D-021 · The invoice amount on the first screen is the visitor's to set · 2026-12-16

**Context:** Beside the strongest references with names hidden, Weir led on identity and proof but lost one thing to a money-transfer app's first screen: that screen is a working quote a visitor can type into, while Weir's showed a fixed €50,000 example and asked for a wallet before anyone could try their own amount.
**Decision:** The amount in "Your €50,000 invoice, due …, costs at most" is an input. Every figure that depends on it (the headline number, the sentence under it, the scene's dollar scale and caption, the buy panel's amount) follows the vault's own `quote` read for the typed amount, a simulation that needs no wallet. The first HTML is unchanged: it carries the server's quote for €50,000. Amounts above what the vault can lock right now (its free assets over the band's width) are refused with that limit in words; while a quote is pending or the amount is invalid, the stale figures dim. After a buy, the success state links the cover's own page.
**Evidence:** E-014.

## D-022 · A wide series, and a headline that says when it holds · 2026-12-16

**Context:** Three independent reviews named the same weakness: the headline "costs at most" held only while EUR/USD stayed inside a 2% band (1.0808 to 1.1008), while the page opened on a 2025 move worth $8,195 on the same invoice, of which that cover would have paid $1,000. Two also asked why a payer wouldn't simply buy the euros now.
**Decision:** Series 4 offers the same terms with the ceiling at 1.18, about a 10% rise; for €50,000 it costs $200.28 against $173.37 and pays up to $4,960 against $1,000. The first screen opens on it and lets the visitor choose either series. The headline's condition now sits directly under the number at every width ("if EUR/USD fixes at or below 1.1800"), the sentence below says what happens past the ceiling, and a line answers "why not buy the euros today" with the live amount it would tie up. The project added 20,000 USDC of liquidity to carry the wider covers, disclosed with the rest. Smaller fixes from the same reviews: the buy buttons disable while the amount is invalid; the amount field is named for screen readers; the note prints exact amounts with the stroops in small type, so one amount never shows two ways; its state reads as a printed path, not as buttons; the chart says the testnet feed "paused" rather than "stale"; the link preview shows the live figure; the 404 page offers the four places.
**Evidence:** E-015.

## D-023 · A cover page re-reads the chain when it opens · 2026-12-16

**Context:** In the timed demo run, the cover page opened right after a payment still showed the cover as funded and its fixing as pending: pages render from the server's read, which can be a minute old.
**Decision:** The cover's note and its steps render first from the server's read, so the page is complete without JavaScript, and then re-read that cover and its series from the chain in the browser, as the ledger already does. Transaction links for a step that happened in the last minute appear when the server's read catches up.
**Evidence:** E-016.

## D-024 · A new vault for the void race; the first one stays, retired · 2026-12-18

**Context:** Review on 2026-12-18 found that the deployed vault let anyone void a series when the oracle had no record for the expiry slot yet. Reflector posts a slot's record about 25 seconds after the slot, so in that gap a caller could turn a fixing into refunds. A Soroban contract without an upgrade function cannot be changed in place, and the first vault has none.
**Decision:** Fix the contract (a missing record, or a missing guard record, voids a series only once the 12-hour fix window has closed; a frozen or diverging record still voids at once, because it is already posted and final), with two tests that fail without the fix. Deploy it as a new vault, move the first vault's free liquidity into it, and recreate the two public series with identical terms, before either public series fixes. The first vault is kept on the site as retired vault v1: its ledger, its cover pages under /v1/cover/, its covers in the finder, and settlement of its open covers. Its proofs (the round trip, the refusal, the settlements from the page) stay where they ran rather than being re-run, and `verify` reads the round trip from v1.
**Alternatives:** Leave the race and document it (rejected: a fixing that anyone can cancel contradicts the claim that neither side can move the price). Re-run every proof on the new vault (deferred: the payout path is unchanged code, and the testnet EUR feed holds one value at weekends, so a fixing needs weekday trading hours).
**Evidence:** E-017.
