import Link from "next/link";
import { paysWhen, type CoverView, type SeriesView } from "@/lib/book";
import { eur, short, stamp, usd2, usd2down } from "@/lib/format";
import { CONTRACTS, coverHref, isProjectAccount } from "@/lib/network";

/** Where a cover stands, in one phrase: what the vault holds for it, owes it, or paid it. */
export function coverState(c: CoverView, s: SeriesView): string {
  if (s.status === "Void") return c.claimed ? `refunded ${usd2down(c.owed ?? 0)}` : `void, ${usd2down(c.owed ?? 0)} refund due`;
  if (s.status === "Fixed") return c.claimed ? `paid ${usd2down(c.owed ?? 0)}` : `fixed, ${usd2down(c.owed ?? 0)} owed`;
  return `${usd2(c.maxPayout)} locked`;
}

/** Covers as rows that open their note, in the given vault (the current one by default). */
export function CoverList({
  covers,
  series,
  showOwner = true,
  vault = CONTRACTS.vault,
}: {
  covers: CoverView[];
  series: SeriesView[];
  showOwner?: boolean;
  vault?: string;
}) {
  return (
    <ul className="grid gap-2">
      {covers.map((c) => {
        const s = series[c.series];
        return (
          <li key={c.id}>
            <Link
              href={coverHref(vault, c.id)}
              className="grid min-h-11 gap-x-4 gap-y-0.5 rounded-xl border border-rule px-4 py-3 no-underline transition-colors hover:border-mist sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"
            >
              <span>
                <span className="font-head font-bold text-foam tabular-nums">
                  Cover {c.id} · {eur(c.notional)}
                </span>
                <span className="block text-small text-mist tabular-nums">
                  {paysWhen(s)}
                </span>
                <span className="block text-small text-dim">
                  Fixes {stamp(s.expiry)}
                  {showOwner && (
                    <>
                      {" "}
                      · <span className="font-code">{short(c.owner)}</span>
                      {isProjectAccount(c.owner) && " (this project’s test account)"}
                    </>
                  )}
                  {!s.isPublic && " · test series"}
                </span>
              </span>
              <span className="font-head text-small font-semibold text-mist tabular-nums">{coverState(c, s)} →</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
