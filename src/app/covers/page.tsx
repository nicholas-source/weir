import type { Metadata } from "next";
import { CoverFinder } from "@/components/cover-finder";
import { CoverList } from "@/components/cover-list";
import { PageHead } from "@/components/page-head";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { readBook } from "@/lib/book-cache";

// The page renders whole from cached contract reads, so readers without JavaScript see the data;
// a navigation to it may wait for that render instead of showing a shared shell first.
export const instant = false;

export const metadata: Metadata = {
  title: "Your covers · Weir",
  description: "Find the Weir cover notes an account owns on Stellar testnet, and open any cover to see it fixed and paid.",
};

export default async function CoversPage() {
  const book = await readBook();
  const all = [...book.covers].reverse();
  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <SiteHeader ledger={book.ledger} />
      <main id="main" tabIndex={-1} className="pb-[clamp(2rem,4vw,3rem)]">
        <PageHead id="covers-h" title="Your covers">
          Every cover is a note on testnet, owned by the account that bought it. Find yours to see what is locked for it, how it was
          fixed, and whether it has been paid.
        </PageHead>
        <CoverFinder book={book} />
        <section aria-labelledby="all-h" className="mt-[clamp(2rem,4vw,3rem)]">
          <h2 id="all-h" className="font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
            Every cover in the vault, newest first · {all.length}
          </h2>
          <div className="mt-3">
            <CoverList covers={all} series={book.series} />
          </div>
        </section>
      </main>
      <SiteFooter book={book} />
    </div>
  );
}
