import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { CoverLive } from "@/components/cover-live";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { eventFor, type Book, type CoverView, type SeriesView } from "@/lib/book";
import { readBook, readRetiredBook } from "@/lib/book-cache";
import { eur, rate, stamp } from "@/lib/format";
import { coverHref } from "@/lib/network";

// The page renders whole from cached contract reads, so readers without JavaScript see the data;
// a navigation to it may wait for that render instead of showing a shared shell first.
export const instant = false;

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
  if (!f) {
    // A cover from the retired vault, linked before the vault was replaced: send it to its page there.
    const retired = /^\d{1,6}$/.test(id) ? await readRetiredBook() : null;
    if (retired?.covers.some((x) => x.id === Number(id))) redirect(coverHref(retired.vaultAddress, Number(id)));
    notFound();
  }
  const { book, c, s } = f;
  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <SiteHeader ledger={book.ledger} />
      <main id="main" tabIndex={-1} className="pb-[clamp(2rem,4vw,3rem)]">
        <CoverLive
          initialCover={c}
          initialSeries={s}
          readAt={book.readAt}
          events={{
            bought: eventFor(book, "bought", { cover: c.id }),
            fixed: eventFor(book, "fixed", { series: s.id }),
            voided: eventFor(book, "voided", { series: s.id }),
            claimed: eventFor(book, "claimed", { cover: c.id }),
          }}
        />
      </main>
      <SiteFooter book={book} />
    </div>
  );
}
