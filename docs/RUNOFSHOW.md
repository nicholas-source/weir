# Weir — run-of-show (draft)

**Thesis in one line:** *FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.*

Target: under 3:00. Lead with the invoice, escalate to the transaction, close on the thesis. Every number on screen is read from Stellar testnet.

Status: draft. Beats marked **(needs M2)** wait on the wallet checkout and the public refusal series. A timed cold run is recorded here once both exist.

---

## Pre-flight

- [ ] The live app open on the deployed origin, console clean
- [ ] Wallet on testnet, holding test USDC (Friendbot, trustline, swap; D-007)
- [ ] Demo series created 20 minutes before, expiring on a weekday slot inside trading hours (D-006), with a short expiry so the fixing happens during the demo
- [ ] Refusal series created alongside it, with the guard limit set tight enough that the real EURC gap exceeds it; disclosed on screen as configured to demonstrate the refusal
- [ ] Tabs: the vault on stellar.expert, the oracle on stellar.expert, a terminal at the repo root
- [ ] Backup: the recorded round trip (docs/evidence/E-007) and screenshots

## Cold open — the invoice (0:00–0:20)

> "A business pays a €50,000 supplier invoice in dollar stablecoins. In 2025 that invoice cost $50,990 in January and $59,185 by September. The exchange rate is their risk until the day they pay."

On screen: the 2025 line under the thesis, with its ECB link.

## Act 1 — the ceiling (0:20–1:20)

1. The first screen: "Your €50,000 invoice, due Fri 15 Jan, costs at most $54,259."
   > "That's the most it can cost, as long as the euro fixes below 1.1008."
2. Scrub the scene back through the day's oracle records; stop on the hatched stretch.
   > "Every point is a Reflector record on Stellar. This one is stale: the same value for over an hour. Weir won't fix on a record like that."
3. **Buy the cover from a wallet (needs M2).** The note appears, funded, its seal stating the locked amount.
   > "The moment it's sold, the vault has locked everything it could ever owe on it. That's fully funded."

## Act 2 — the fixing, and the refusal (1:20–2:30)

4. **Fix the demo series at its expiry (needs M2).** The payout lands in the wallet.
   > "Anyone can call fix. The contract reads the oracle's record for that exact five-minute slot, nothing else. Calling it later or earlier changes nothing."
5. **The decisive moment: fix the refusal series (needs M2).** The contract refuses: the two sources disagree. Void; the premium comes back.
   > "When the price can't be confirmed, nobody wins by default. The series is void and every premium is refunded."
6. Terminal: `npm run verify`
   > "No keys, no wallet: this recomputes the payout from the oracle's own record and checks the vault's books."

## Close — the thesis (2:30–2:50)

> "FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move."
