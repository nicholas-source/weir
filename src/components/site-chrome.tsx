import Link from "next/link";
import type { Book } from "@/lib/book";
import { hm, usd0 } from "@/lib/format";
import { CONTRACTS, NETWORK } from "@/lib/network";
import site from "@/lib/site.json";
import { SiteNav } from "./site-nav";
import { WeirMark } from "./weir-mark";

/** The mark and the name, as one link home. */
export function Lockup({ size = "md" }: { size?: "md" | "lg" }) {
  return (
    <Link
      href="/"
      aria-label="Weir, home"
      className={`flex min-h-11 items-center font-head leading-none font-extrabold tracking-[-0.045em] text-foam no-underline ${
        size === "lg" ? "gap-3 text-[2.1rem]" : "gap-2 text-[1.7rem]"
      }`}
    >
      <WeirMark className={size === "lg" ? "h-[2.1rem] w-auto" : "h-[1.55rem] w-auto"} />
      weir
    </Link>
  );
}

/** The header every page shares: the lockup, the four places, and the ledger the page was read at. */
export function SiteHeader({ ledger }: { ledger: number }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-rule py-3 sm:flex-nowrap sm:py-4">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-crest focus:px-4 focus:py-2 focus:font-head focus:font-semibold focus:text-[oklch(0.2_0.04_35)]"
      >
        Skip to content
      </a>
      <Lockup />
      <span className="flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 font-head text-label font-medium whitespace-nowrap text-mist sm:order-last">
        <span aria-hidden="true" className="size-[0.45rem] rounded-full bg-water" />
        <span className="max-sm:hidden">Stellar testnet · ledger {ledger.toLocaleString("en-US")}</span>
        <span className="sm:hidden">testnet</span>
      </span>
      <div className="max-sm:order-last max-sm:w-full sm:mr-auto">
        <SiteNav />
      </div>
    </header>
  );
}

const link = "whitespace-nowrap underline decoration-rule underline-offset-4 hover:decoration-mist";

/** The footer every page shares: the tailwater below the weir. A gauge board of live readings,
 *  each with where it was read, then the ways in and the ways to check. */
export function SiteFooter({ book }: { book: Book }) {
  const settled = book.covers.filter((c) => c.claimed).length;
  const readings: { label: string; value: string; source: React.ReactNode }[] = [
    {
      label: "EUR/USD",
      value: book.spot ? book.spot.price.toFixed(5) : "no record",
      source: (
        <>
          <a className={link} href={`${NETWORK.explorer}/contract/${CONTRACTS.fiatOracle}`}>
            Reflector
          </a>{" "}
          record {book.spot ? `${hm(book.spot.at)} UTC` : ""}
        </>
      ),
    },
    {
      label: "In the vault",
      value: usd0(book.vault.total),
      source: (
        <>
          {usd0(book.vault.locked)}{" "}
          <a className={link} href={`${NETWORK.explorer}/contract/${CONTRACTS.vault}`}>
            locked
          </a>{" "}
          behind cover
        </>
      ),
    },
    {
      label: "Covers",
      value: `${book.covers.length} sold`,
      source: (
        <>
          {settled} paid or refunded,{" "}
          <Link className={link} href="/ledger">
            {book.series.length} series
          </Link>
        </>
      ),
    },
    {
      label: "Ledger",
      value: book.ledger.toLocaleString("en-US"),
      source: <>Stellar testnet, read {hm(book.readAt)} UTC</>,
    },
  ];

  return (
    <footer className="mt-[clamp(1.5rem,4vw,3rem)] pb-8 text-small">
      {/* The drop from the page to its tailwater: the level, the crest, the spill, the lower level. */}
      <svg viewBox="0 0 1200 44" preserveAspectRatio="none" className="block h-11 w-full" aria-hidden="true">
        <path d="M0 6H226" stroke="var(--color-water)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" fill="none" />
        <path
          d="M226 6H246C262 6 268 22 276 32S292 40 316 40H1200"
          stroke="var(--color-rule)"
          strokeWidth="1.5"
          vectorEffect="non-scaling-stroke"
          fill="none"
        />
        <path d="M222 6H250" stroke="var(--color-crest)" strokeWidth="4" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>

      <div className="mt-[clamp(1.25rem,3vw,2rem)] grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div>
          <Lockup size="lg" />
          <p className="mt-3 max-w-[40ch] font-read text-body text-mist">
            <em className="text-foam">FX protection for stablecoin invoices:</em> fully funded the moment it&rsquo;s sold, paid at a
            price neither side can move.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-6 font-head">
          <div>
            <h2 className="text-label font-semibold tracking-[0.08em] text-dim uppercase">Use it</h2>
            <ul className="mt-1">
              {[
                ["/", "Buy cover"],
                ["/covers", "Your covers"],
                ["/ledger", "Ledger"],
                ["/vault", "Vault"],
              ].map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-foam no-underline hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <h2 className="text-label font-semibold tracking-[0.08em] text-dim uppercase">Check it</h2>
            <ul className="mt-1">
              {[
                ["https://github.com/nicholas-source/weir#verify-without-trusting-this-readme", "Verify it yourself"],
                [`${NETWORK.explorer}/contract/${CONTRACTS.vault}`, "The vault contract"],
                [`${NETWORK.explorer}/contract/${CONTRACTS.fiatOracle}`, "The oracle"],
                ["https://github.com/nicholas-source/weir", "Source code"],
              ].map(([href, label]) => (
                <li key={label}>
                  <a href={href} className="inline-flex min-h-11 min-w-11 items-center font-semibold text-foam no-underline hover:underline">
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>
      </div>

      {/* The gauge board: what the chain says right now, and where each reading came from. */}
      <section aria-labelledby="gauge-h" className="mt-8 rounded-2xl border border-rule bg-river-raised">
        <h2 id="gauge-h" className="flex items-center gap-2 border-b border-rule px-4 py-2.5 font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
          <span aria-hidden="true" className="size-[0.45rem] rounded-full bg-water" />
          Gauge board · live from testnet
        </h2>
        <dl className="grid grid-cols-2 lg:grid-cols-4">
          {readings.map((r, i) => (
            <div
              key={r.label}
              className={`px-4 py-3.5 ${i % 2 === 1 ? "border-l border-rule" : ""} ${i >= 2 ? "max-lg:border-t max-lg:border-rule" : ""} ${
                i === 2 ? "lg:border-l lg:border-rule" : ""
              }`}
            >
              <dt className="font-head text-label font-semibold text-dim">{r.label}</dt>
              <dd className="mt-0.5 font-head text-[clamp(1.05rem,0.95rem+0.5vw,1.35rem)] font-bold text-foam tabular-nums">{r.value}</dd>
              <dd className="mt-0.5 text-dim">{r.source}</dd>
            </div>
          ))}
        </dl>
      </section>

      <p className="mt-5 max-w-[54ch] text-dim">
        {site.name} runs on Stellar testnet only. The contract is unaudited, and the vault&rsquo;s liquidity is seeded by this project.
        Every figure about the vault, its series and its covers is read from the chain or the oracle, never typed in.
      </p>
    </footer>
  );
}
