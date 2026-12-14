# Weir — build rules and pinned context

FX protection for stablecoin invoices: fully funded the moment it's sold, paid at a price neither side can move.

**Read `docs/STATE.md` first.** It is the current truth: what works, what's deployed, what's next.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Repo layout

```text
src/            Next.js app (App Router): the first screen, the cover flow, the vault view
contracts/      Soroban contracts, a Cargo workspace [phase M1]
scripts/        Runnable, idempotent scripts: one per demo beat, plus the first-screen audit
docs/           STATE, PLAN, DECISIONS, EVIDENCE, CONTEXT (see "Where things live")
docs/evidence/  Durable captures of every proof that can die (tx JSON, oracle reads)
internal/       Research and strategy: gitignored, never committed
```

Web app, from the root: `npm run dev`, `npm run lint`, `npm run typecheck`, `npm run build`. Contracts, from `contracts/`: `cargo fmt --all --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`, `stellar contract build`.

## Pinned versions

Looked up on 2026-12-14, never from memory. Re-check before any upgrade.

| | Pinned |
| --- | --- |
| Node.js | 26 LTS (`engines: >=26.14.0`; 26.15.0 is the newest 26.x). **25 and below must not be used** |
| Next.js | 16.5.1 · React 19.3.1 |
| TypeScript | 6.0.3: the newest the lint toolchain accepts (`typescript-eslint` peer range `>=4.8.4 <6.1.0`). **7.x must not appear** until that range allows it |
| ESLint | 10.17.0 · `eslint-config-next` 16.5.1 |
| Tailwind CSS | 4.3.3 |
| `@stellar/stellar-sdk` | 17.5.0 (requires Node >=22.12), pinned exactly when first installed |
| `@creit.tech/stellar-wallets-kit` | 2.8.0, pinned exactly when first installed |
| Rust | 1.100.1, target `wasm32v1-none` |
| `soroban-sdk` | 30.0.0 (Protocol 30) |
| Stellar CLI | 30.0.1 |

```bash
curl -s https://endoflife.date/api/nodejs.json | jq -r '[.[] | select(.lts != false)][0].latest'
npm view <pkg> version
npm view <tool> peerDependencies
cargo search soroban-sdk --limit 1
```

## Rules

1. **No mocks, no fake data, no demo mode.** Every rendered value comes from a real source: the chain (Soroban contracts and Horizon on testnet) or an oracle record. The contracts are authoritative for positions, collateral and fixings; the oracle contracts are authoritative for prices.
2. **Verify every SDK and contract call before writing it.** TypeScript: the installed types (`node_modules/<pkg>/**/*.d.ts`). Rust: the `soroban-sdk` 30.0.0 docs. Oracle and token contracts: invoke them on testnet and record the result in `docs/CONTEXT.md`. If a call cannot be verified, stop and say so.
3. **Phase-gated.** Build the current milestone only, then stop for confirmation. Milestones and exit criteria are in `docs/PLAN.md`; the current one is in `docs/STATE.md`.
4. **Every write persists, and the UI shows the persisted state**: a confirmed transaction and the contract state read back after it, never an object built in memory.
5. **Tests cover failure paths**, not just the happy path: stale or diverging oracle reads, late fixing, void and refund, withdrawals against locked collateral.
6. **Nothing private is ever committed.** The repository is public from its first commit, so files, commit messages and branch names are written for the public. Secrets live in env vars only, with blank-valued keys in `.env.example`; research and strategy live in the gitignored `internal/`. Never bypass the pre-commit guard with `--no-verify` without the maintainer's say-so, and never rewrite pushed history.
7. **Never cut scope silently.** Cuts are the maintainer's decision. Present the tradeoff on technical merit (security model, attack surface, composability, latency), not on time or effort, and record an accepted cut in `docs/DECISIONS.md`.
8. **Complete, not just working.** No dead ends: every button does something real, or isn't there. No `TODO` stubs, placeholder text or "coming soon" paths on any route a visitor can reach. Every input is validated; every failure has a message and a way out. The core claim has tests that fail if it stops being true, and a clean clone runs from the README alone.
9. **Verify, never assume.** Check facts, APIs, data shapes and versions at their source before using them; render and measure UI before calling it done; ask the maintainer when a choice is theirs. Anything not yet checked is marked `unverified` and not built on.

## Domain rules

- **Amounts are integers end to end.** USDC and EURC use 7 decimals onchain; oracle prices use the oracle's own decimals (Reflector fiat: 14). Convert at the UI boundary only. Never pass a float to a contract.
- **Expiries are aligned to the oracle's 300-second slots** and stored in whole seconds (Soroban ledger time has whole-second resolution).
- **The payout formula is the contract's, not the UI's.** For a call spread, payout = N × min(max(S − K, 0), C − K); a put spread mirrors it. The UI reads it back from the contract.
- **Locked collateral is never withdrawable.** The vault invariant `locked ≥ Σ max payouts of open positions` has a property test and a public read function.
- **Every displayed value says where it came from:** a contract read with its ledger, a transaction hash, or an oracle record with its timestamp.

## Frontend conventions

- **`DESIGN-RULES.md` is the authority for every interface** (layout, type, spacing, colour, touch, states), above any tool. Build mobile-first at 375 px, and screenshot 375 and 1440 before committing a UI change.
- Tokens live in `src/app/globals.css`. Type sizes use `clamp()` with rem floors and ceilings, never a fraction of the viewport width. The design direction is set at milestone M0 and recorded in `docs/DECISIONS.md`.
- Fonts through `next/font` only; never `<link>` tags to font CDNs.
- Every animation respects `prefers-reduced-motion`, and timelines are cleaned up on unmount.
- Async calls are wrapped in `try/catch` with a shared error component; a failure never strands a flow in an in-flight state.

## Verification before any gate

| Part | Gate |
| --- | --- |
| Web app | `npm run lint` (zero warnings) · `npm run typecheck` · `npm test` (from the first test) · `npm run build` |
| Contracts | `cargo fmt --check` · `cargo clippy --all-targets -- -D warnings` · `cargo test` · `stellar contract build` |

All of it is green before any milestone closes, and CI runs the same commands on every push.

## Where things live

| Concern | File |
| --- | --- |
| Current truth: what works, what's deployed, what's next | `docs/STATE.md` (read it first) |
| Milestones, the build window and its checkpoints, work items | `docs/PLAN.md` |
| Why we chose what we chose | `docs/DECISIONS.md` (append-only) |
| Proof that things work, and every public claim it backs | `docs/EVIDENCE.md` (raw captures in `docs/evidence/`) |
| Demo script and video script | `docs/RUNOFSHOW.md`, `docs/VIDEO.md` |
| Verified facts about dependencies, and traps | `docs/CONTEXT.md`. Read it before touching any integration. |
| Research and strategy | `internal/` (gitignored) |

## Operating protocol

- **Start:** read `docs/STATE.md`, the time left in the build window (`docs/PLAN.md`), the open work items for the current milestone, and the last three entries of `docs/DECISIONS.md`. Say the next action back before starting.
- **Work:** one item at a time, as a small commit to `main` that passes the gate, with the evidence in the commit message.
- **Parallel agents** only on independent items with their own acceptance criteria, each in its own git worktree, each merged only when its gate is green. Never two agents on the demo path at once.
- **Commits are public.** Before every commit, read `git diff --cached --stat` and stage paths by name. Messages say what changed and why, plainly; they never carry strategy, remarks about other teams, keys, private URLs or unverified claims ("works", "audited", "secure").
- **Before publishing** a README change, a post, the submission or the video: every factual sentence in it has a `verified` row in the claims table in `docs/EVIDENCE.md`, re-checked against live state that day.
- **Finish:** append EVIDENCE and DECISIONS, update CONTEXT and the claims table, tick finished work items with their evidence, rewrite `docs/STATE.md`, commit.
- **Truth rule:** never write a claim into STATE, the README or a commit message that wasn't verified in the same session. Write `unverified` instead.
- **Decisions:** never relitigate an accepted decision without new evidence; supersede it with a new entry.

## Design rules

Read `DESIGN-RULES.md` before any UI work. It's the authority for layout, type, spacing, colour, touch and states: skills and tools work inside it, and it wins any conflict. Build mobile-first at 375 px, with sizes and colours from the tokens in `src/app/globals.css`, and screenshot 375 and 1440 before committing a UI change.
