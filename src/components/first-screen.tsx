import Link from "next/link";
import { BuyPanel } from "@/components/buy-panel";
import { FixingLedger } from "@/components/fixing-ledger";
import { VaultView } from "@/components/vault-view";
import { WalletProvider } from "@/components/wallet-context";
import { CoverNote } from "@/components/cover-note";
import { Signature } from "@/components/signature";
import type { Variant } from "@/components/signature-live";
import {
  day,
  daysBetween,
  eur,
  rate,
  short,
  stamp,
  usd0,
  usd2,
} from "@/lib/format";
import site from "@/lib/site.json";
import type { Snapshot } from "@/lib/snapshot";

export function FirstScreen({ s, variant }: { s: Snapshot; variant: Variant }) {
  const q = s.quote;
  const ser = s.series;
  return (
    <div className="mx-auto max-w-page px-4 sm:px-8">
      <header className="flex items-center justify-between gap-4 border-b border-rule py-4">
        <Link
          href="/"
          aria-label="Weir, home"
          className="flex min-h-11 items-center gap-[0.15rem] font-head text-[1.75rem] leading-none font-extrabold tracking-[-0.045em] text-foam no-underline"
        >
          weir
          <i
            aria-hidden="true"
            className="inline-block h-[0.2rem] w-[0.55rem] rounded-[1px] bg-crest"
          />
        </Link>
        <span className="flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 font-head text-label font-medium whitespace-nowrap text-mist">
          <span
            aria-hidden="true"
            className="size-[0.45rem] rounded-full bg-water"
          />
          Stellar testnet · ledger {s.ledger.toLocaleString("en-US")}
        </span>
      </header>

      <WalletProvider>
        <main>
          {/* On phones the scene follows the number, inside the first screen; on wide screens it
            sits beside the whole left column. */}
          <section className="grid gap-[clamp(1.5rem,3.5vw,3rem)] pt-[clamp(1.5rem,4vw,3.25rem)] pb-[clamp(2rem,4vw,3.5rem)] lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:grid-rows-[auto_1fr] lg:gap-y-0 lg:[grid-template-areas:'lead_sig'_'rest_sig']">
            <div className="lg:[grid-area:lead]">
              <h1 className="max-w-[34ch] font-read text-lede text-mist">
                <em className="text-foam">
                  FX protection for stablecoin invoices:
                </em>{" "}
                fully funded the moment it&rsquo;s sold, paid at a price neither
                side can move.
              </h1>
              <p className="mt-3 max-w-[44ch] text-small text-dim">
                In 2025 a €50,000 invoice cost $50,990 in January and $59,185 by
                September, at the{" "}
                <a
                  href="https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A"
                  className="underline decoration-rule underline-offset-4 hover:decoration-mist"
                >
                  ECB&rsquo;s reference rates
                </a>
                .
              </p>
              <p className="mt-[clamp(1.1rem,2.6vw,2rem)] font-head text-ask font-semibold text-foam">
                Your {eur(q.notional)} invoice, due {day(ser.expiry)}, costs at
                most
              </p>
              <p className="mt-1 font-head text-ceiling font-extrabold tracking-[-0.035em] text-white tabular-nums [font-variation-settings:'opsz'_96]">
                <span className="mr-[0.05em] align-[0.62em] text-[0.55em] font-bold tracking-normal text-mist">
                  $
                </span>
                {usd0(q.maxCost).replace("$", "")}
              </p>
            </div>
            <div className="lg:[grid-area:sig]">
              <Signature snapshot={s} variant={variant} />
            </div>
            <div className="lg:[grid-area:rest]">
              <p className="max-w-[40ch] text-mist lg:mt-3.5">
                as long as EUR/USD fixes at or below{" "}
                <b className="font-semibold text-foam">{rate(ser.ceiling)}</b>.
                Today it would cost{" "}
                <b className="font-semibold text-foam">{usd0(q.costNow)}</b>.
                Cover is{" "}
                <b className="font-semibold text-foam">{usd2(q.premium)}</b>,
                and the{" "}
                <b className="font-semibold text-foam">{usd0(q.maxPayout)}</b>{" "}
                the vault could owe is locked the moment you buy.
              </p>
              <dl className="mt-5 grid grid-cols-2 border-t border-rule">
                {[
                  ["Protection starts", rate(ser.strike)],
                  ["Protection ends", rate(ser.ceiling)],
                  ["Fixed from the oracle at", stamp(ser.expiry)],
                  ["Rate now", rate(q.spot, 5)],
                ].map(([k, v], i) => (
                  <div
                    key={k}
                    className={`border-b border-rule py-3 ${i % 2 === 0 ? "pr-4" : ""}`}
                  >
                    <dt className="font-head text-label font-medium tracking-[0.02em] text-dim">
                      {k}
                    </dt>
                    <dd className="font-head text-[1.1rem] font-bold tabular-nums">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <BuyPanel
                series={ser.id}
                strike={ser.strike}
                defaultNotional={q.notional}
                freeAssets={s.vault.free}
              />
            </div>
          </section>

          <FixingLedger />

        <VaultView />

          <section
            aria-labelledby="note-h"
            className="grid gap-[clamp(1.5rem,4vw,3.5rem)] border-t border-rule pt-[clamp(2rem,5vw,4rem)] pb-[clamp(2.5rem,5vw,4.5rem)] lg:grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)] lg:items-start"
          >
            <div>
              <h2
                id="note-h"
                className="font-head text-h2 font-bold tracking-[-0.02em]"
              >
                Then it&rsquo;s a note, and the note is funded.
              </h2>
              <p className="mt-3 max-w-[36ch] text-mist">
                The terms are printed from the cover itself, the seal states
                what the vault paid, and the state changes once: fixed and paid,
                or void and refunded. This one is real: bought, fixed and paid
                on testnet.
              </p>
              <p className="mt-4 max-w-[36ch] text-small text-dim">
                Vault now: {usd2(s.vault.total)} USDC, {usd2(s.vault.locked)}{" "}
                locked behind open cover. Quotes use{" "}
                {Math.round(ser.sigma * 100)}% volatility, set by the vault;
                fixings are checked against{" "}
                {ser.guardSymbol ?? "no second source"}
                {ser.guardBps ? ` within ${ser.guardBps} bp` : ""}, and a value
                unchanged for {ser.maxUnchangedSlots} slots is refused.
              </p>
            </div>
            <CoverNote s={s} />
          </section>
        </main>
      </WalletProvider>

      <footer className="border-t border-rule py-5 font-code text-small text-dim">
        {site.name} on Stellar testnet. Vault {short(s.contracts.vault)} ·
        Reflector fiat {short(s.contracts.fiatOracle)} · read{" "}
        {s.readAt.slice(0, 16).replace("T", " ")} UTC, re-read every five
        minutes ·{" "}
        <a
          className="underline underline-offset-4"
          href="https://github.com/nicholas-source/weir"
        >
          source
        </a>
        . Days to fixing: {daysBetween(q.spotAt, ser.expiry)}.
      </footer>
    </div>
  );
}
