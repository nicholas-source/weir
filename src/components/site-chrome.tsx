import Link from "next/link";
import { short } from "@/lib/format";
import { CONTRACTS } from "@/lib/network";
import site from "@/lib/site.json";
import { SiteNav } from "./site-nav";

/** The header every page shares: the wordmark, the four places, and the ledger the page was read at. */
export function SiteHeader({ ledger }: { ledger: number }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-rule py-3 sm:flex-nowrap sm:py-4">
      <Link
        href="/"
        aria-label="Weir, home"
        className="flex min-h-11 items-center gap-[0.15rem] font-head text-[1.75rem] leading-none font-extrabold tracking-[-0.045em] text-foam no-underline"
      >
        weir
        <i aria-hidden="true" className="inline-block h-[0.2rem] w-[0.55rem] rounded-[1px] bg-crest" />
      </Link>
      <span className="flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 font-head text-label font-medium whitespace-nowrap text-mist sm:order-last">
        <span aria-hidden="true" className="size-[0.45rem] rounded-full bg-water" />
        <span className="max-sm:hidden">Stellar testnet · </span>
        <span className="sm:hidden">testnet · </span>
        ledger {ledger.toLocaleString("en-US")}
      </span>
      <div className="max-sm:order-last max-sm:w-full sm:mr-auto">
        <SiteNav />
      </div>
    </header>
  );
}

/** The footer every page shares: where the numbers come from, and the way to check them. */
export function SiteFooter({ readAt, extra }: { readAt: number; extra?: React.ReactNode }) {
  const read = new Date(readAt * 1000).toISOString().slice(0, 16).replace("T", " ");
  return (
    <footer className="grid gap-3 border-t border-rule py-6 text-small text-dim sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
      <p className="font-code">
        {site.name} on Stellar testnet. Vault{" "}
        <a className="underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/contract/${CONTRACTS.vault}`}>
          {short(CONTRACTS.vault)}
        </a>{" "}
        · Reflector fiat{" "}
        <a className="underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/contract/${CONTRACTS.fiatOracle}`}>
          {short(CONTRACTS.fiatOracle)}
        </a>{" "}
        · read {read} UTC{extra}
      </p>
      <ul className="flex flex-wrap gap-x-4 font-head font-semibold">
        <li>
          <a className="inline-flex min-h-11 items-center underline underline-offset-4" href="https://github.com/nicholas-source/weir#verify-without-trusting-this-readme">
            Verify it yourself
          </a>
        </li>
        <li>
          <a className="inline-flex min-h-11 items-center underline underline-offset-4" href="https://github.com/nicholas-source/weir">
            Source
          </a>
        </li>
      </ul>
    </footer>
  );
}
