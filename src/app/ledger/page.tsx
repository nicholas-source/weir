import type { Metadata } from "next";
import { FixingLedger } from "@/components/fixing-ledger";
import { PageHead } from "@/components/page-head";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { readBook } from "@/lib/book-cache";

// The page renders whole from cached contract reads, so readers without JavaScript see the data;
// a navigation to it may wait for that render instead of showing a shared shell first.
export const instant = false;

export const metadata: Metadata = {
  title: "The fixing ledger · Weir",
  description: "Every Weir series on Stellar testnet: what fixes when, at what price, why a fixing was refused, and who was paid.",
};

export default async function LedgerPage() {
  const book = await readBook();
  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <SiteHeader ledger={book.ledger} />
      <main id="main" tabIndex={-1}>
        <section aria-labelledby="ledger-h" className="pb-[clamp(2rem,4vw,3rem)]">
          <PageHead id="ledger-h" title="The fixing ledger">
            Every series the vault has sold. A series protects invoices due at one time, and each card says when it pays. At that
            time anyone can fix it from the oracle&rsquo;s published record, or void it if the vault
            refuses the record, and then pay its covers. The vault decides; this page only asks.
          </PageHead>
          <FixingLedger initial={book} />
        </section>
      </main>
      <SiteFooter book={book} />
    </div>
  );
}
