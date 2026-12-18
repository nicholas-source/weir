import type { Metadata } from "next";
import { FixingLedger } from "@/components/fixing-ledger";
import { PageHead } from "@/components/page-head";
import { SiteFooter, SiteHeader } from "@/components/site-chrome";
import { readBook, readRetiredBook } from "@/lib/book-cache";
import { NETWORK, RETIRED } from "@/lib/network";

// The page renders whole from cached contract reads, so readers without JavaScript see the data;
// a navigation to it may wait for that render instead of showing a shared shell first.
export const instant = false;

export const metadata: Metadata = {
  title: "The fixing ledger · Weir",
  description: "Every Weir series on Stellar testnet: what fixes when, at what price, why a fixing was refused, and who was paid.",
};

export default async function LedgerPage() {
  const [book, retired] = await Promise.all([readBook(), readRetiredBook()]);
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
        {retired && RETIRED && (
          <section id="retired" aria-labelledby="retired-h" className="border-t border-rule pt-[clamp(2rem,4vw,3rem)] pb-[clamp(2rem,4vw,3rem)]">
            <h2 id="retired-h" className="font-head text-h2 font-bold tracking-[-0.02em]">
              Retired vault {RETIRED.label}
            </h2>
            <p className="mt-3 max-w-[70ch] text-mist">
              Retired on {RETIRED.retired_on}: {RETIRED.reason} Its history stays on testnet and is read from it here: every
              series, fixing, refusal and payment. Open covers in it stay funded and settle as before.{" "}
              <a className="font-code underline decoration-rule underline-offset-4" href={`${NETWORK.explorer}/contract/${RETIRED.vault}`}>
                {RETIRED.vault.slice(0, 4)}…{RETIRED.vault.slice(-4)}
              </a>
            </p>
            <FixingLedger initial={retired} retired />
          </section>
        )}
      </main>
      <SiteFooter book={book} />
    </div>
  );
}
