# Weir

**FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.**

[![ci](https://github.com/nicholas-source/weir/actions/workflows/ci.yml/badge.svg)](https://github.com/nicholas-source/weir/actions/workflows/ci.yml)
[Live app](https://weir-omega.vercel.app) ·
[Demo video (2:55)](https://youtu.be/zuaJcHYKHPY) ·
[Vault on testnet](https://stellar.expert/explorer/testnet/contract/CDG3WF7JTGEAPCOHP55WYETQJK6QBDC5SLR4UPQQJXE74RNAFUQF525O) ·
[Proof](#proof-nothing-here-is-a-mockup) ·
[How to run](#how-to-run) ·
[Limits](#limits)

[![The live first screen: the most a €50,000 invoice due 15 January can cost, with the amount editable, beside the invoice's cost drawn as water rising against a weir](docs/media/first-screen.png)](https://weir-omega.vercel.app)

A business that pays a €50,000 supplier invoice in dollar stablecoins carries the exchange rate until the day it pays. In 2025 that same invoice cost **$50,990 on 13 January and $59,185 on 17 September** at the ECB's reference rates ([1.0198 and 1.1837](https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A)). FX providers sell forward contracts for this ([Bibby, 2025](https://www.bibbyfinancialservices.com/assets/documents/bltcaabb0e00358b2d2/blte04864e15d01ca6f/trading-places-bfs-international-trade-report-2025.pdf)); on Stellar, we found no live product that sells it onchain (public project lists and repositories, checked December 2026).

Weir sells **capped FX cover** from a USDC vault on Stellar. A cover pays the difference if EUR/USD fixes above its strike, up to a ceiling, so the invoice costs at most a known amount. Two things make it trustworthy:

- **Fully funded the moment it's sold.** Buying locks the cover's full maximum payout in the vault, in the same transaction. Liquidity providers cannot withdraw locked collateral; a buy the vault cannot fund in full is refused.
- **Paid at a price neither side can move.** At expiry anyone may fix the series, and the contract reads the Reflector oracle's record for that exact five-minute slot, nothing else. It refuses a missing record, a frozen feed (the same value for an hour) and a record that disagrees with a second source; then the series is void and every premium is refunded.

**Who it's for:** a business that owes a known euro amount later and pays in dollar stablecoins: an importer settling euro suppliers in USDC, an agency or freelancer whose costs are in euros, a platform paying out to European sellers. It caps the dollar cost of that one invoice today, for a premium, without a credit line or a bank account in the euro. On the other side are liquidity providers, who fund the vault and earn the premiums.

**Why not hold EURC, or take a bank forward?** Buying the euros today ties up the whole invoice now, and keeps none of the gain if the euro falls before the due date. A bank forward fixes the rate both ways, so you keep none of that gain either, and it usually needs a credit line with an FX provider. A Weir cover costs a premium and nothing else: on 18 Dec 2026, with the testnet oracle at 1.0704, the vault quoted $154.35 to cap a €50,000 invoice up to EUR/USD 1.18 (0.29% of the invoice's $53,520 cost that day) and $137.51 up to 1.1008 (0.26%). If the euro falls, you pay the lower rate.

**Invoice dates.** A series can expire at any five-minute oracle slot the vault admin chooses, from ten minutes ahead. Today two series are on sale, both fixing on Fri 15 Jan 2027 at 14:00 UTC; an invoice due on another date needs a series for that date.

**Related work on Stellar.** [Hedgehog FX Swap](https://communityfund.stellar.org/submissions/rec5LpAd2YYGkMTnZ) (SCF #21) swaps stablecoin principal and swaps it back at maturity at a forward rate. [Soroban Smart Option Contract](https://communityfund.stellar.org/submissions/recZCNsXQQM03va9Q) (SCF #14) settles options from an oracle fed by its own price service. [Lusty](https://lusty.finance) sells covered calls and cash-secured puts on XLM and BTC for yield, on testnet. Weir differs in what it sells and how it settles: a capped cover on one invoice, its whole maximum payout locked at sale, fixed from the public Reflector record for one five-minute slot, and refused, voided and refunded when that record is frozen or disagrees with a second source.

**Judges, start here** (no wallet needed for any of it):

1. [The first screen](https://weir-omega.vercel.app): type your own invoice amount and the vault quotes it live. A minute.
2. [The ledger](https://weir-omega.vercel.app/ledger): every series, how it was fixed or why it was refused, and who was paid, each with its transaction. A minute.
3. [A cover's page](https://weir-omega.vercel.app/v1/cover/5): one cover sold, fixed from the oracle and paid, step by step. Thirty seconds.
4. `npm run verify`: checks a paid cover's fixing against the oracle's own answer for the expiry slot and recomputes the payout, with no keys. A minute.

## Proof: nothing here is a mockup

Everything below is on Stellar testnet now. It ran in Weir's first vault, [v1](https://stellar.expert/explorer/testnet/contract/CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK), which was replaced on 2026-12-18 by the [current vault](https://stellar.expert/explorer/testnet/contract/CDG3WF7JTGEAPCOHP55WYETQJK6QBDC5SLR4UPQQJXE74RNAFUQF525O) to fix the void race described under [Limits](#limits). v1 stays on testnet: its settled series and payments are unchanged, its open covers stay funded and settle there, and the ledger shows it as a retired vault. One full round trip ran on 2026-12-14 against the real Reflector oracle ([script](scripts/testnet-round-trip.sh), [state](deployments/testnet.json)):

| Step | What happened | Transaction |
| --- | --- | --- |
| Deposit | A liquidity provider put 1,000 USDC into the vault | [`f8818072…`](https://stellar.expert/explorer/testnet/tx/f88180724ada6da5dae1791e6aa3ed9ebf378d559d3b2eb17dfb6fea0ad661ce) |
| Series | EUR call on Reflector fiat EUR, strike 1.0748, ceiling 1.0798, fixing 18:50 UTC, guarded by EURC | [`80c848b6…`](https://stellar.expert/explorer/testnet/tx/80c848b6b8de72acc48019d846d6172cc5fa86e13590114fa36775ab1ba37eaa) |
| Buy | €10,000 of cover for a 6.2101128 USDC premium; the 50 USDC maximum payout locked | [`1a061efa…`](https://stellar.expert/explorer/testnet/tx/1a061efaaaf1b5545db13b4b7257d15877c60bc1b3fbc51501ae8fc7b01dd7eb) |
| Fix | Fixed from the 18:50 UTC record, 1.07539948; EURC 12 bp away, inside the 50 bp guard | [`53e84d00…`](https://stellar.expert/explorer/testnet/tx/53e84d008dea07def6141aa9cc8bb5dee35bdf04cba0aa792a3e6773ea555244) |
| Claim | Paid €10,000 × (1.07539948 − 1.0748) = 5.9948402 USDC, exactly | [`3eb01d6e…`](https://stellar.expert/explorer/testnet/tx/3eb01d6ea8be7d1f59a5c3b43aa718a2597376916cbd1a056c7d23598e513a52) |

**The refusal, on a real oracle fault.** On 2026-12-14 the testnet Reflector feed repeated one exact EUR value for over an hour. Series 2 fixed into that stretch at 21:05 UTC, and the vault refused: `fix(2)` returned its *Frozen* error. From the live page, a wallet that doesn't own the cover voided the series ([`d0a2515d…`](https://stellar.expert/explorer/testnet/tx/d0a2515d7d84d63f61e42b01802767c03c3bf2971c5a207d97afde86dfb8fd90)) and claimed the refund ([`cf4b58d3…`](https://stellar.expert/explorer/testnet/tx/cf4b58d3707d787f1e9e7589784dc4f42c54297c4673819c901add1d0f0d8a5f)); the 5.2866820 USDC premium went back to the cover's owner. The 13 frozen records are in [`docs/evidence/E-011`](docs/evidence/E-011/frozen-records.txt).

**Settled from the page, by anyone.** On 2026-12-16 a wallet that does not own cover 5 fixed series 3 from the Reflector record for 11:25 UTC ([`f8af4cbe…`](https://stellar.expert/explorer/testnet/tx/f8af4cbef5f0e02e64639a45c5e59520898d973db703dbfb33ee32bd078362fa)) and paid it ([`6011b906…`](https://stellar.expert/explorer/testnet/tx/6011b906c7a974e223c6c21cbe2dd20fb38f144a0c36389f4892f9561a1e56f3)); the 5.9994654 USDC went to the cover's owner. The same day a brand-new testnet account got test USDC and bought €50,000 of cover from the first screen ([`774e9fd0…`](https://stellar.expert/explorer/testnet/tx/774e9fd0d887f5ee27ebb174ed12b9daaec4e22456d0b6544ebe6fab4219b444)); the vault locked exactly the 1,000 USDC maximum payout plus the premium.

Each transaction's RPC record is saved in [`docs/evidence/E-007`](docs/evidence/E-007), so the proof outlives a testnet reset. Measured on the deployed contract, a quote costs 3.6 million CPU instructions (0.91% of Soroban's limit) and a fix with all its checks 8.1 million (2.0%).

Two contract faults surfaced only on testnet and are fixed, with regression tests ([D-012](docs/DECISIONS.md)): a premium priced from the ledger clock changed between the buyer's signature and execution, and a series with no covers could not be fixed.

### Verify without trusting this README

```bash
git clone https://github.com/nicholas-source/weir && cd weir
npm ci
npm run verify      # reads the current vault, the paid cover in v1 and the live series from testnet; no keys
```

`verify` checks the round trip's fixing against the Reflector oracle's own record for the expiry slot, recomputes the payout from it and checks the vault's accounting. Reflector keeps about 21 hours of history, so after that the record is read from the network's trace of the fix transaction (saved in [`docs/evidence/E-007`](docs/evidence/E-007)): the price the oracle returned to the vault, inside that transaction, which Horizon confirms succeeded. In a browser, with no wallet: the [current vault](https://stellar.expert/explorer/testnet/contract/CDG3WF7JTGEAPCOHP55WYETQJK6QBDC5SLR4UPQQJXE74RNAFUQF525O), the [first vault, v1](https://stellar.expert/explorer/testnet/contract/CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK) and the [Reflector fiat oracle](https://stellar.expert/explorer/testnet/contract/CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W).

## How it works

| Piece | Where | What it guarantees |
| --- | --- | --- |
| Vault | [`contracts/vault/src/lib.rs`](contracts/vault/src/lib.rs) | USDC deposits mint shares; withdrawals never touch locked collateral; a virtual share offset blocks first-depositor inflation |
| Pricing | [`contracts/vault/src/pricing.rs`](contracts/vault/src/pricing.rs) | Black-76 call and put spreads in 18-decimal integers; within 2.7 × 10⁻¹¹ of a double-precision reference on 136 cases ([generator](scripts/pricing-reference.py)) |
| Series and cover | [`contracts/vault/src/cover.rs`](contracts/vault/src/cover.rs) | Terms fixed at creation; a buy locks the full maximum payout and the premium until settlement |
| Fix, void, claim | [`contracts/vault/src/cover.rs`](contracts/vault/src/cover.rs) | Payout = notional × min(max(fixing − strike, 0), ceiling − strike), from the expiry record only; refusals void the series and refund premiums |
| The site | [`src/`](src) | Four places: **Buy cover** (any invoice amount, quoted by the vault's own `quote`), **Your covers** (find covers by wallet or address; every cover has its own page), **Ledger** (every series, its fixing or the reason it was refused, every payment), **Vault** (what is held, what is locked behind which series, every deposit and withdrawal). Pages are server-rendered from contract reads and the vault's own events, so they read without JavaScript |

Two public series fix on Fri 15 Jan 2027 at 14:00 UTC from the same strike, 1.0808, at 6% volatility: one with its ceiling at 1.18 (for €50,000, up to $4,960 paid) and one at 1.1008 (up to $1,000). The first screen lets the visitor choose, and the vault quotes the premium live; it changes with the rate and the time to expiry. The volatility is the vault's setting, taken from the 5.45% 90-day realised volatility of the ECB rate. Why each choice was made is in [`docs/DECISIONS.md`](docs/DECISIONS.md); verified facts about every dependency, with the traps found, are in [`docs/CONTEXT.md`](docs/CONTEXT.md).

## How to run

**The one command:** `npm ci && npm run dev`, then open http://localhost:3000. It runs against the live contracts on Stellar testnet.

**Environment variables:** none. The app reads Stellar testnet directly; no keys, accounts or secrets are needed to run it, test it or verify it. Node 26 is required (`engines` in `package.json`).

Web app (Node 26):

```bash
npm ci
npm run dev           # http://localhost:3000, reading from testnet
npm test              # 25 tests: payouts against real claims, rounding, series states, refusals; no keys, no network
npm run lint && npm run typecheck && npm run build
```

Contracts (Rust 1.100.1, target `wasm32v1-none`, Stellar CLI 30.0.1):

```bash
cd contracts
cargo test            # 36 tests: vault invariants, pricing against the reference, settlement
stellar contract build
```

The full round trip on testnet, deploying a fresh vault if the contract changed (creates three local testnet identities funded by Friendbot; needs `jq`):

```bash
scripts/testnet-round-trip.sh
```

Buy from the page with a Stellar wallet on testnet (Varial, xBull, Albedo, LOBSTR, Hana or Rabet); "Get test USDC" funds a new account in one signature. A copyable CLI command is offered for visitors without a wallet. An end-to-end run with a real web wallet: `scripts/e2e-wallet-buy.cjs`.

## Limits

- **Testnet only, and not audited.** The vault's liquidity is seeded by this project: 41,000 USDC went into v1 ([E-010, E-015](docs/EVIDENCE.md)), and on 2026-12-18 its free 29,063.51 USDC moved to the current vault ([E-017](docs/EVIDENCE.md)). Every cover sold so far was bought by this project's own test accounts; the ledger marks them.
- **A void race, found in review on 2026-12-18 and fixed the same day.** Reflector posts a slot's record about 25 seconds after the slot, and v1 let anyone void a series in that gap, turning a fixing into refunds. In the current vault a missing record voids a series only once the 12-hour fix window has closed; two tests fail without the fix ([`cover.rs`](contracts/vault/src/cover.rs), [`test_cover.rs`](contracts/vault/src/test_cover.rs)). v1 still has the race; its two open series fix on 15 Jan 2027. The current vault has sold one cover so far (€1,000 on series 0, bought by a project test account, [E-017](docs/EVIDENCE.md)) and none of its series has fixed yet, so its fix and payout path is proven by the tests and by v1's settlements, not yet by a settlement of its own.
- **Testnet can be reset.** None is scheduled: Stellar's [network docs](https://developers.stellar.org/docs/networks) (read 2026-12-16) list no more resets in 2026 and none announced for 2027, with at least two weeks' notice. Every transaction cited here is captured in [`docs/evidence/`](docs/evidence) so the proof outlives a reset.
- **Testnet price feeds are imperfect.** Reflector's testnet fiat EUR held one value overnight and updates coarsely in the evening ([E-002](docs/evidence/E-002-reflector-fx-feed-2026-12-14.txt), [E-008](docs/evidence/E-008-eur-evening-testnet-vs-mainnet.txt)); Weir refuses to fix on such a record, which is why fixings are set in trading hours.
- **The guard limit is provisional.** The public series checks EURC within 30 bp, set from a handful of readings. On 2026-12-16 EURC sat 30.1 bp below fiat EUR at a fixing, so the short test series that proved the payout used 50 bp, labelled on the ledger ([D-017](docs/DECISIONS.md)). A Chainlink guard is not built.
- **Transaction links come from an indexer.** Testnet RPC keeps contract events for about seven days, so the pages read the vault's event history from stellar.expert and find each transaction through Horizon. If that indexer is down, every page still renders from contract reads, without the links.
- **One stroop of dust.** A fixed series keeps 0.0000001 USDC locked after its covers are paid: the amount owed rounds up at the fix and the payment rounds down.
- **Basis and dollar risk.** A cover pays against the oracle's EUR/USD, not the rate your bank gives you, and pays in USDC, which is treated as worth a dollar.
- **Volatility is the vault's setting,** not a market-implied figure.
- **A buy can straddle an oracle slot** between simulation and execution and fail cleanly; quote again.
