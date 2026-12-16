# Weir

FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move. A Soroban vault on Stellar testnet sells capped EUR/USD cover, priced onchain and settled from the Reflector oracle's record for the expiry slot. The [README](README.md) explains the product and links every proof.

## How to run

The one command, from the repository root (Node 26 required, see `engines` in `package.json`):

```bash
npm ci && npm run dev    # http://localhost:3000, reading the live contracts on Stellar testnet
```

**Environment variables:** none. No keys, accounts or secrets are needed to run, test or verify it. A live deployment is at https://weir-omega.vercel.app.

Checks, all without keys or network writes:

```bash
npm test                 # web tests (Vitest)
npm run verify           # reads the vault, a paid cover and the live series from testnet; recomputes a payout from the oracle's record
npm run lint && npm run typecheck && npm run build
```

Contracts (Rust 1.100.1, target `wasm32v1-none`, Stellar CLI 30.0.1):

```bash
cd contracts
cargo test
stellar contract build
```

`scripts/testnet-round-trip.sh` runs a full deposit, series, buy, fix and claim on testnet with three new Friendbot-funded identities (needs `jq`). It writes to testnet; the commands above do not.

## On Stellar testnet

| What | ID |
| --- | --- |
| Weir vault | `CC3PDJIITPAHINEPTV3EGOKHOB734UEI5OPLXUXAWGJCIZOTO7SEDXIK` |
| Reflector fiat oracle (EUR fixing) | `CCSSOHTBL3LEWUCBBEB5NJFC2OKFRC74OWEIJIZLRJBGAAU4VMU5NV4W` |
| Reflector CEX oracle (EURC guard) | `CCYOZJCOPG34LLQQ7N24YXBM7LL62R7ONMZ3G6WZAAYPB5OYKOMJRN63` |

Public series: 4 and 1. Every address and transaction is in [`deployments/testnet.json`](deployments/testnet.json); the proofs are in [`docs/EVIDENCE.md`](docs/EVIDENCE.md), with raw captures in [`docs/evidence/`](docs/evidence).

## Layout

```text
src/            Next.js app: Buy cover, Your covers, Ledger, Vault
src/lib/        Contract reads (chain.ts, book.ts), formatting, tests (*.test.ts)
contracts/      Soroban vault: lib.rs (vault), pricing.rs (Black-76), cover.rs (series, buy, fix, void, claim)
scripts/        verify.mjs, the testnet round trip, end-to-end browser runs
deployments/    testnet.json: contract IDs and transactions
docs/           DECISIONS, EVIDENCE, CONTEXT (verified dependency facts), evidence/
```

## Conventions

- Amounts are integers end to end: USDC uses 7 decimals onchain, Reflector fiat prices 14. Conversion happens at the UI boundary only.
- The contract is authoritative for positions, collateral, fixings and payments. To show what a cover is owed before it is claimed, the UI repeats the contract's arithmetic on the payout per unit the contract stored (`owedUnits` in `src/lib/book.ts`, tested against real claims); the payment itself is made by the contract.
- No mocks or fake data: every rendered value comes from a contract read, a transaction or an oracle record.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
