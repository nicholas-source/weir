"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { coverView, seriesState, seriesView, type BookEvent, type CoverView, type SeriesView } from "@/lib/book";
import { readCover, readSeries } from "@/lib/chain";
import { voidReason } from "@/lib/errors";
import { eur, rate, short, stamp, usd2, usd7 } from "@/lib/format";
import { CONTRACTS, NETWORK, PUBLIC_SERIES, RETIRED, coverHref, isProjectAccount, seriesAnchor } from "@/lib/network";
import { CopyLink } from "./copy-link";
import { CoverNoteView } from "./cover-note";
import { SettleCover } from "./settle-cover";
import { TxLink } from "./tx-link";

type Events = { bought?: BookEvent; fixed?: BookEvent; voided?: BookEvent; claimed?: BookEvent };

/** A cover's note and its life on testnet. Rendered first from the server's read (up to a minute
 *  old, and complete without JavaScript), then re-read from the chain in the browser, so a cover
 *  fixed or paid a moment ago shows as such. */
export function CoverLive({
  initialCover,
  initialSeries,
  events,
  readAt,
  vault = CONTRACTS.vault,
}: {
  initialCover: CoverView;
  initialSeries: SeriesView;
  events: Events;
  readAt: number;
  vault?: string;
}) {
  const retired = RETIRED && vault === RETIRED.vault ? RETIRED : null;
  const [view, setView] = useState({ c: initialCover, s: initialSeries, now: readAt });
  useEffect(() => {
    let live = true;
    Promise.all([readCover(initialCover.id, vault), readSeries(initialCover.series, vault)])
      .then(([cr, sr]) => {
        if (!live) return;
        const publicIds = retired ? retired.public_series : PUBLIC_SERIES;
        setView({ c: coverView(initialCover.id, cr.value, sr.value), s: seriesView(initialCover.series, sr.value, publicIds), now: Math.floor(Date.now() / 1000) });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [initialCover.id, initialCover.series, vault, retired]);
  const { c, s, now } = view;
  const st = seriesState(s, now);
  const { bought, fixed, voided, claimed } = events;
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
            <Link className="underline underline-offset-4" href={`/ledger#${seriesAnchor(vault, s.id)}`}>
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
        <SettleCover cover={c.id} refund={refund} owed={c.owed} vault={vault} />
      ) : (
        <>After the fixing, anyone can send the payout; the contract pays only the owner.</>
      ),
    },
  ];

  return (
    <>
        <nav aria-label="Breadcrumb" className="pt-[clamp(1.25rem,3vw,2rem)] text-small text-dim">
          <Link className="underline decoration-rule underline-offset-4 hover:decoration-mist" href="/covers">
            Your covers
          </Link>{" "}
          / {retired ? `Retired vault ${retired.label} / ` : ""}Cover {c.id}
        </nav>
        {retired && (
          <p className="mt-2 max-w-[70ch] text-small text-mist">
            This cover is in Weir&rsquo;s retired vault {retired.label}, retired on {retired.retired_on}: {retired.reason} It stays on
            testnet and settles as before; new cover is sold from the current vault.
          </p>
        )}
        <div className="mt-3 grid gap-[clamp(1.5rem,4vw,3.5rem)] lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)] lg:items-start">
          <div>
            <h1 className="sr-only">
              Cover {c.id}: protection on {eur(c.notional)} from {rate(s.strike)} to {rate(s.ceiling)}
            </h1>
            <CoverNoteView
              level={2}
              r={{
                vault,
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
              <CopyLink path={coverHref(vault, c.id)} />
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
                {isProjectAccount(c.owner) && <span className="text-dim"> · this project’s test account</span>}
              </dd>
              <dt className="text-dim">Series</dt>
              <dd>
                <Link className="underline decoration-rule underline-offset-4" href={`/ledger#${seriesAnchor(vault, s.id)}`}>
                  Series {s.id}
                </Link>
                {s.isPublic ? "" : ", a test series"} · {s.guard ? `checked against ${s.guard.symbol} within ${s.guard.bps} bp` : "no second source"}
              </dd>
            </dl>
          </section>
        </div>
    </>
  );
}
