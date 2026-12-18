import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { TxLink } from "@/components/tx-link";
import { VaultView } from "@/components/vault-view";
import { readBook } from "@/lib/book-cache";
import { eur, rate, short, stamp, usd2, usd2down } from "@/lib/format";
import { CONTRACTS, NETWORK } from "@/lib/network";

// The page renders whole from cached contract reads, so readers without JavaScript see the data;
// a navigation to it may wait for that render instead of showing a shared shell first.
export const instant = false;

export const metadata: Metadata = {
  title: "The vault · Weir",
  description: "The USDC vault behind every Weir cover on Stellar testnet: what it holds, what is locked behind open cover, and how to fund it.",
};

export default async function VaultPage() {
  const book = await readBook();
  const open = book.series.filter((s) => s.status === "Open" && s.locked > 0);
  const inSeries = (status: string) => (c: { series: number }) => book.series[c.series]?.status === status;
  const settled = {
    premiums: book.series.filter((s) => s.status === "Fixed").reduce((a, s) => a + s.premiums, 0),
    paid: book.covers.filter(inSeries("Fixed")).reduce((a, c) => a + (c.owed ?? 0), 0),
    refunded: book.covers.filter(inSeries("Void")).filter((c) => c.claimed).reduce((a, c) => a + (c.owed ?? 0), 0),
  };
  const flows = book.events.filter((e) => e.kind === "deposit" || e.kind === "withdraw").slice(0, 8);
  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <SiteHeader ledger={book.ledger} />
      <main id="main" tabIndex={-1} className="pb-[clamp(2rem,4vw,3rem)]">
        <section aria-labelledby="vault-h">
          <PageHead id="vault-h" title="The vault behind every cover">
            Liquidity providers fund the payouts and earn the premiums. When cover is sold, the most it can pay is locked in the same
            transaction, and stays locked until its series settles. Only the rest can be withdrawn.
          </PageHead>

          <div className="grid gap-[clamp(1.5rem,4vw,3.5rem)] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)] lg:items-start">
            <VaultView initial={book.vault} />

            <aside aria-labelledby="locked-h" className="text-small">
              <h2 id="locked-h" className="font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
                What is locked, and why
              </h2>
              {open.length === 0 ? (
                <p className="mt-3 text-mist">No cover is open, so nothing is locked.</p>
              ) : (
                <ul className="mt-3 grid gap-3">
                  {open.map((s) => (
                    <li key={s.id} className="border-t border-rule pt-3">
                      <p className="font-head text-body font-bold tabular-nums text-foam">{usd2(s.locked)}</p>
                      <p className="mt-0.5 text-mist">
                        <Link className="underline decoration-rule underline-offset-4 hover:decoration-mist" href={`/ledger#series-${s.id}`}>
                          Series {s.id}
                        </Link>
                        : {eur(s.sold)} of EUR/USD cover from {rate(s.strike)} to {rate(s.ceiling)}, fixing {stamp(s.expiry)}. The most it can pay,
                        plus its premiums.
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-5 text-dim">
                The vault{" "}
                <a className="font-code underline underline-offset-4" href={`${NETWORK.explorer}/contract/${CONTRACTS.vault}`}>
                  {short(CONTRACTS.vault)}
                </a>{" "}
                publishes total, locked and free assets through its <code className="font-code">state</code> read; withdrawals stop at what
                is free. Its liquidity is seeded by this project.
              </p>
            </aside>
          </div>

          <div className="mt-[clamp(2rem,4vw,3rem)] grid gap-[clamp(1.5rem,4vw,3.5rem)] border-t border-rule pt-[clamp(1.5rem,3vw,2.25rem)] lg:grid-cols-2">
            <section aria-labelledby="terms-h">
              <h2 id="terms-h" className="font-head text-ask font-semibold">
                What a provider earns, and risks
              </h2>
              <dl className="mt-3 grid gap-3 text-mist">
                <div>
                  <dt className="font-head font-semibold text-foam">Earns</dt>
                  <dd>
                    Every premium paid into the vault. Shares are a slice of the whole vault, so each premium raises what every share is
                    worth.
                  </dd>
                </div>
                <div>
                  <dt className="font-head font-semibold text-foam">Risks</dt>
                  <dd>
                    Paying covers. A cover can cost up to the maximum locked for it; a series that fixes at or beyond its ceiling pays
                    all of it.
                  </dd>
                </div>
                <div>
                  <dt className="font-head font-semibold text-foam">Can withdraw</dt>
                  <dd>Only what is free. What open covers could owe stays locked until their series settles.</dd>
                </div>
              </dl>
              <p className="mt-4 text-small text-dim">
                Settled so far:{" "}
                <b className="font-semibold text-mist tabular-nums">{usd2(settled.premiums)}</b> in premiums from fixed series,{" "}
                <b className="font-semibold text-mist tabular-nums">{usd2down(settled.paid)}</b> paid to their covers, and{" "}
                <b className="font-semibold text-mist tabular-nums">{usd2down(settled.refunded)}</b> refunded after a refusal.
              </p>
            </section>

            <section aria-labelledby="flows-h">
              <h2 id="flows-h" className="font-head text-ask font-semibold">
                Deposits and withdrawals
              </h2>
              {flows.length === 0 ? (
                <p className="mt-3 text-small text-mist">The vault&rsquo;s history can&rsquo;t be read right now; its balances above are live.</p>
              ) : (
                <ol className="mt-3 grid gap-1.5 text-small">
                  {flows.map((e, i) => (
                    <li key={`${e.ts}-${i}`} className="flex flex-wrap justify-between gap-x-4 border-b border-rule pb-1.5 tabular-nums text-mist">
                      <span>
                        <span className="font-semibold text-foam">{e.kind === "deposit" ? "Deposit" : "Withdrawal"}</span>{" "}
                        {e.amount != null ? usd2(e.amount) : ""} · <span className="font-code">{e.who ? short(e.who) : ""}</span>
                      </span>
                      <span className="text-dim">
                        {stamp(e.ts)}
                        {e.tx && (
                          <>
                            {" "}
                            · <TxLink hash={e.tx} />
                          </>
                        )}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </section>
      </main>
      <SiteFooter book={book} />
    </div>
  );
}
