import Link from "next/link";
import type { Book } from "@/lib/book";
import { voidReason } from "@/lib/errors";
import { day, usd2 } from "@/lib/format";
import { RETIRED, seriesAnchor } from "@/lib/network";

/** The mechanism in three moves, each with a live figure from the vaults and a door to where it
 *  can be checked. It reads as a course, left to right, not as a grid of cards. The figures count
 *  the current vault and the retired one, whose covers still settle. */
export function HowItWorks({ books }: { books: Book[] }) {
  const open = books.flatMap((b) => b.covers.filter((c) => b.series[c.series]?.status === "Open"));
  const locked = books.reduce((n, b) => n + b.vault.locked, 0);
  const lockedRetired = books.filter((b) => b.vaultAddress === RETIRED?.vault).reduce((n, b) => n + b.vault.locked, 0);
  const fixedCount = books.reduce((n, b) => n + b.series.filter((s) => s.status === "Fixed").length, 0);
  const paid = books.reduce((n, b) => n + b.events.filter((e) => e.kind === "claimed" && !e.refund).length, 0);
  const refusalBook = books.find((b) => b.events.some((e) => e.kind === "voided"));
  const refusal = refusalBook?.events.find((e) => e.kind === "voided");
  const refusalWhere = refusalBook && RETIRED && refusalBook.vaultAddress === RETIRED.vault ? ` of vault ${RETIRED.label}` : "";

  const steps = [
    {
      title: "Funded the moment it’s sold",
      body: (
        <>
          Buying cover locks the most it can pay, in the same transaction, in a USDC vault on Stellar. Right now{" "}
          <b className="font-semibold text-foam tabular-nums">{usd2(locked)}</b> is locked behind {open.length} open{" "}
          {open.length === 1 ? "cover" : "covers"}
          {lockedRetired > 0 &&
            RETIRED &&
            `, ${lockedRetired === locked ? "all" : usd2(lockedRetired)} of it in the retired vault ${RETIRED.label}, whose covers still settle`}.
        </>
      ),
      href: "/vault",
      cta: "See the vault",
    },
    {
      title: "Paid at a price neither side can move",
      body: (
        <>
          At expiry the price is Reflector&rsquo;s published EUR/USD record for that five-minute slot: the same value whoever asks, and
          whenever. Anyone can submit it; the payout goes only to the owner. {fixedCount} {fixedCount === 1 ? "series has" : "series have"}{" "}
          been fixed this way and {paid} {paid === 1 ? "cover" : "covers"} paid.
        </>
      ),
      href: "/ledger",
      cta: "See the fixings",
    },
    {
      title: "Refused when the record is wrong",
      body: refusal ? (
        <>
          If the feed is frozen or a second source disagrees, the vault won&rsquo;t fix. The series is voided and every premium refunded.
          On {day(refusal.ts)}, series {refusal.series}
          {refusalWhere} was refused because {voidReason(refusal.reason ?? 0)}.
        </>
      ) : (
        <>If the feed is frozen or a second source disagrees, the vault won&rsquo;t fix. The series is voided and every premium refunded.</>
      ),
      href: refusal?.series !== undefined && refusalBook ? `/ledger#${seriesAnchor(refusalBook.vaultAddress, refusal.series)}` : "/ledger",
      cta: refusal ? "See the refusal" : "See the ledger",
    },
  ];

  return (
    <section aria-labelledby="how-h" className="border-t border-rule pt-[clamp(2rem,5vw,4rem)] pb-[clamp(2.5rem,5vw,4.5rem)]">
      <h2 id="how-h" className="font-head text-h2 font-bold tracking-[-0.02em]">
        How a cover holds
      </h2>
      <ol className="mt-[clamp(1.25rem,3vw,2rem)] grid gap-x-[clamp(1.5rem,3vw,2.5rem)] gap-y-7 lg:grid-cols-3">
        {steps.map((st) => (
          <li key={st.title} className="flex flex-col border-t-2 border-crest/70 pt-4">
            <h3 className="font-head text-ask font-semibold text-foam">{st.title}</h3>
            <p className="mt-2 max-w-[46ch] text-mist">{st.body}</p>
            <Link href={st.href} className="mt-auto inline-flex min-h-11 items-center pt-3 font-head font-semibold text-foam underline underline-offset-4">
              {st.cta}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
