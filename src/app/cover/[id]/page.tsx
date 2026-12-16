import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { CoverNoteView } from "@/components/cover-note";
import { SettleCover } from "@/components/settle-cover";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { TxLink } from "@/components/tx-link";
import { eventFor, seriesState, type Book, type CoverView, type SeriesView } from "@/lib/book";
import { readBook } from "@/lib/book-cache";
import { voidReason } from "@/lib/errors";
import { eur, rate, short, stamp, usd2, usd7 } from "@/lib/format";
import { CONTRACTS, NETWORK } from "@/lib/network";

// One sample cover is prerendered at build; every other cover renders on its first visit.
export async function generateStaticParams() {
  return [{ id: "0" }];
}

async function find(idParam: string): Promise<{ book: Book; c: CoverView; s: SeriesView } | null> {
  if (!/^\d{1,6}$/.test(idParam)) return null;
  const book = await readBook();
  const c = book.covers.find((x) => x.id === Number(idParam));
  if (!c) return null;
  return { book, c, s: book.series[c.series] };
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const f = await find(id);
  if (!f) return { title: "No such cover · Weir" };
  const { c, s } = f;
  return {
    title: `Cover ${c.id}: ${eur(c.notional)} from ${rate(s.strike)} to ${rate(s.ceiling)} · Weir`,
    description: `A Weir cover note on Stellar testnet: protection on ${eur(c.notional)} of EUR/USD from ${rate(s.strike)} to ${rate(s.ceiling)}, fixed from the Reflector record for ${stamp(s.expiry)}.`,
  };
}

export default async function CoverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const f = await find(id);
  if (!f) notFound();
  const { book, c, s } = f;
  const st = seriesState(s, book.readAt);
  const bought = eventFor(book, "bought", { cover: c.id });
  const fixed = eventFor(book, "fixed", { series: s.id });
  const voided = eventFor(book, "voided", { series: s.id });
  const claimed = eventFor(book, "claimed", { cover: c.id });
  const refund = s.status === "Void";
  const formula =
    s.fixingPrice == null
      ? null
      : s.kind === "call"
        ? `${eur(c.notional)} × (${Math.min(s.fixingPrice, s.ceiling).toFixed(8)} − ${rate(s.strike)})`
        : `${eur(c.notional)} × (${rate(s.strike)} − ${Math.max(s.fixingPrice, s.ceiling).toFixed(8)})`;

  const steps: { title: string; when: string | null; body: React.ReactNode; done: boolean }[] = [
    {
      title: "Sold, fully funded",
      when: bought ? stamp(bought.ts) : null,
      done: true,
      body: (
        <>
          {eur(c.notional)} of cover for a premium of {usd7(c.premium)}. In the same transaction the vault locked {usd2(c.maxPayout)}, the
          most this cover can pay.{bought?.tx && <> <TxLink hash={bought.tx} /></>}
        </>
      ),
    },
    {
      title: s.status === "Void" ? "Fixing refused" : "Fixed from the oracle",
      when: stamp(s.expiry),
      done: s.status !== "Open",
      body:
        s.status === "Fixed" && s.fixingPrice != null ? (
          <>
            The Reflector record for this slot was {s.fixingPrice.toFixed(8)}
            {(c.owed ?? 0) > 0 ? `, so the cover is owed ${formula} = ${usd7(c.owed ?? 0)}.` : ", outside the protected band, so the cover is owed nothing."}
            {fixed?.tx && <> <TxLink hash={fixed.tx} /></>}
          </>
        ) : s.status === "Void" ? (
          <>
            The vault refused to fix: {voided?.reason != null ? voidReason(voided.reason) : "its checks failed"}. The series is void and the
            premium comes back in full.{voided?.tx && <> <TxLink hash={voided.tx} /></>}
          </>
        ) : st === "awaiting" || st === "lapsed" ? (
          <>
            Expired. Anyone can fix it from the oracle record, or void it if the vault refuses the record, on{" "}
            <Link className="underline underline-offset-4" href={`/ledger#series-${s.id}`}>
              the ledger
            </Link>
            .
          </>
        ) : (
          <>
            The price will be the Reflector record for {stamp(s.expiry)}: one published value that neither side can move. Until then the{" "}
            {usd2(c.maxPayout)} stays locked.
          </>
        ),
    },
    {
      title: refund ? "Premium refunded" : "Paid to the owner",
      when: claimed ? stamp(claimed.ts) : null,
      done: c.claimed,
      body: c.claimed ? (
        <>
          {usd7(claimed?.amount ?? c.owed ?? 0)} sent to the owner.{claimed?.tx && <> <TxLink hash={claimed.tx} /></>}
        </>
      ) : c.owed != null ? (
        <SettleCover cover={c.id} refund={refund} owed={c.owed} />
      ) : (
        <>After the fixing, anyone can send the payout; the contract pays only the owner.</>
      ),
    },
  ];

  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <SiteHeader ledger={book.ledger} />
      <main className="pb-[clamp(2rem,4vw,3rem)]">
        <nav aria-label="Breadcrumb" className="pt-[clamp(1.25rem,3vw,2rem)] text-small text-dim">
          <Link className="underline decoration-rule underline-offset-4 hover:decoration-mist" href="/covers">
            Your covers
          </Link>{" "}
          / Cover {c.id}
        </nav>
        <div className="mt-3 grid gap-[clamp(1.5rem,4vw,3.5rem)] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start">
          <div>
            <h1 className="sr-only">
              Cover {c.id}: protection on {eur(c.notional)} from {rate(s.strike)} to {rate(s.ceiling)}
            </h1>
            <CoverNoteView
              level={2}
              r={{
                vault: CONTRACTS.vault,
                cover: c.id,
                series: s.id,
                notional: c.notional,
                premium: c.premium,
                maxPayout: c.maxPayout,
                strike: s.strike,
                ceiling: s.ceiling,
                expiry: s.expiry,
                status: s.status,
                claimed: c.claimed,
                fixingPrice: s.fixingPrice,
                payout: c.owed,
              }}
            />
            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
              <CopyLink path={`/cover/${c.id}`} />
              <p className="max-w-[44ch] text-small text-dim">Attach it to the invoice: whoever opens it sees this cover as the chain records it, every transaction linked.</p>
            </div>
          </div>

          <section aria-labelledby="life-h">
            <h2 id="life-h" className="font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
              This cover on testnet
            </h2>
            <ol className="mt-3">
              {steps.map((step, i) => (
                <li key={step.title} className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 pb-6 last:pb-0">
                  {i < steps.length - 1 && <span aria-hidden="true" className="absolute top-7 bottom-1 left-[0.8rem] w-px bg-rule" />}
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 grid size-[1.65rem] place-items-center rounded-full border font-head text-label font-bold ${
                      step.done ? "border-water bg-water text-[oklch(0.17_0.03_200)]" : "border-rule text-dim"
                    }`}
                  >
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-head font-bold text-foam">
                      {step.title}
                      <span className="sr-only">{step.done ? " (done)" : " (not yet)"}</span>
                    </p>
                    {step.when && <p className="text-small text-dim">{step.when}</p>}
                    <div className="mt-1 text-small text-mist">{step.body}</div>
                  </div>
                </li>
              ))}
            </ol>
            <dl className="mt-6 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-rule pt-4 text-small">
              <dt className="text-dim">Owner</dt>
              <dd className="truncate">
                <a className="font-code underline decoration-rule underline-offset-4" href={`${NETWORK.explorer}/account/${c.owner}`}>
                  {short(c.owner)}
                </a>
              </dd>
              <dt className="text-dim">Series</dt>
              <dd>
                <Link className="underline decoration-rule underline-offset-4" href={`/ledger#series-${s.id}`}>
                  Series {s.id}
                </Link>
                {s.isPublic ? "" : ", a test series"} · {s.guard ? `checked against ${s.guard.symbol} within ${s.guard.bps} bp` : "no second source"}
              </dd>
            </dl>
          </section>
        </div>
      </main>
      <SiteFooter book={book} />
    </div>
  );
}
