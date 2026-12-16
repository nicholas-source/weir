import type { Metadata } from "next";
import Link from "next/link";
import { PageHead } from "@/components/page-head";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { VaultView } from "@/components/vault-view";
import { readBook } from "@/lib/book-cache";
import { eur, rate, short, stamp, usd2 } from "@/lib/format";
import { CONTRACTS, NETWORK } from "@/lib/network";

export const metadata: Metadata = {
  title: "The vault · Weir",
  description: "The USDC vault behind every Weir cover on Stellar testnet: what it holds, what is locked behind open cover, and how to fund it.",
};

export default async function VaultPage() {
  const book = await readBook();
  const open = book.series.filter((s) => s.status === "Open" && s.locked > 0);
  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <SiteHeader ledger={book.ledger} />
      <main className="pb-[clamp(2rem,4vw,3rem)]">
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
        </section>
      </main>
      <SiteFooter readAt={book.readAt} />
    </div>
  );
}
