"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { eventFor, loadBook, paysWhen, seriesState, type Book, type CoverView, type SeriesView } from "@/lib/book";
import { precheck } from "@/lib/chain";
import { explain, voidReason } from "@/lib/errors";
import { eur, short, stamp, usd2, usd7 } from "@/lib/format";
import { coverHref, isProjectAccount, seriesAnchor } from "@/lib/network";
import { TxLink } from "./tx-link";
import { WalletPicker, useWallet } from "./wallet-context";

/** For an expired open series: whether a fix would pass, and if not, why, and whether a void would. */
type Check = { fix: true } | { fix: false; reason: string; canVoid: boolean };

const STATE_WORDS: Record<ReturnType<typeof seriesState>, string> = {
  selling: "Selling cover",
  closed: "Sales closed; fixes at expiry",
  awaiting: "Expired; awaiting its fixing",
  lapsed: "Fix window closed; can only be voided",
  fixed: "Fixed",
  void: "Void",
};

/** Every series in the vault, grouped by what it needs: settling first, then on sale, then the
 *  settled record. Fixing, voiding and paying are open to anyone, as in the contract. */
export function FixingLedger({ initial, retired = false }: { initial: Book; retired?: boolean }) {
  const vault = initial.vaultAddress;
  // The retired vault's ledger sits under its own heading, so its groups are one level down.
  const GroupHeading = retired ? "h3" : "h2";
  const { address, loadWallets } = useWallet();
  const [book, setBook] = useState(initial);
  const [checks, setChecks] = useState<Record<number, Check>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string; hash?: string } | null>(null);
  const [wantWallet, setWantWallet] = useState(false);
  const now = book.readAt;

  // Live state after an action: contract reads only; the settlement history keeps what the server read.
  const refresh = useCallback(async () => {
    const live = await loadBook({ withEvents: false, vault });
    setBook((b) => ({ ...live, events: b.events }));
  }, [vault]);

  // The server's read can be a minute old; re-read the chain once on arrival.
  useEffect(() => {
    let live = true;
    loadBook({ withEvents: false, vault })
      .then((fresh) => live && setBook((b) => ({ ...fresh, events: b.events })))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [vault]);

  // Whether each expired, open series would be fixed or refused, asked of the contract itself.
  useEffect(() => {
    let live = true;
    const due = book.series.filter((s) => s.status === "Open" && book.readAt >= s.expiry);
    Promise.all(
      due.map(async (s): Promise<[number, Check]> => {
        try {
          await precheck("fix", s.id, vault);
          return [s.id, { fix: true }];
        } catch (e) {
          const reason = explain(e instanceof Error ? e.message : String(e));
          const canVoid = await precheck("void", s.id, vault).then(
            () => true,
            () => false,
          );
          return [s.id, { fix: false, reason, canVoid }];
        }
      }),
    ).then((r) => live && setChecks(Object.fromEntries(r)));
    return () => {
      live = false;
    };
  }, [book, vault]);

  const act = async (label: string, run: (addr: string) => Promise<{ hash: string }>, done: string) => {
    if (!address) {
      setWantWallet(true);
      await loadWallets();
      return;
    }
    setNotice(null);
    setBusy(label);
    try {
      const { hash } = await run(address);
      setNotice({ kind: "ok", text: done, hash });
      await refresh();
    } catch (e) {
      setNotice({ kind: "err", text: explain(e instanceof Error ? e.message : String(e)) });
    } finally {
      setBusy(null);
    }
  };

  const fix = (id: number) =>
    act("Fixing from the oracle record…", async (a) => (await import("@/lib/tx")).fixSeries(a, id, vault), `Series ${id} fixed from its oracle record.`);
  const voidIt = (id: number) =>
    act("Voiding the series…", async (a) => (await import("@/lib/tx")).voidSeries(a, id, vault), `Series ${id} is void; every premium can be refunded.`);
  const claim = (cover: number, refund: boolean) =>
    act(
      refund ? "Refunding the premium…" : "Paying the cover…",
      async (a) => (await import("@/lib/tx")).claimCover(a, cover, vault),
      refund ? `Cover ${cover}: premium refunded to its owner.` : `Cover ${cover}: paid to its owner.`,
    );

  const coversOf = (s: SeriesView) => book.covers.filter((c) => c.series === s.id);
  const unsettled = (s: SeriesView) => s.status !== "Open" && coversOf(s).some((c) => !c.claimed && c.owed != null);
  const groups = [
    {
      key: "due",
      title: "Needs settling",
      note: "Expired, or fixed with covers still to pay. Anyone can send these; the money goes to the cover's owner.",
      rows: book.series.filter((s) => (s.status === "Open" && now >= s.expiry) || unsettled(s)),
    },
    {
      key: "selling",
      title: retired ? "Open, fixing later" : "On sale",
      note: retired ? "This vault sells no new cover. These covers stay funded, fix at their time and pay as before." : null,
      rows: book.series.filter((s) => s.status === "Open" && now < s.expiry),
    },
    {
      key: "settled",
      title: "Settled",
      note: "Every cover paid or refunded. The transactions are on testnet.",
      rows: book.series.filter((s) => s.status !== "Open" && !unsettled(s)).reverse(),
    },
  ].filter((g) => g.rows.length > 0);

  const button =
    "min-h-11 rounded-lg border border-foam px-4 font-head text-small font-bold text-foam disabled:opacity-50 hover:bg-[oklch(0.33_0.035_200)]";

  return (
    <div>
      {wantWallet && !address && (
        <div className="mb-5 rounded-2xl border border-rule bg-river-raised p-4 sm:p-5">
          <WalletPicker label="Connect a testnet wallet to send this" />
        </div>
      )}

      <div aria-live="polite" className="min-h-6 text-small">
        {busy && <p className="text-mist">{busy}</p>}
        {notice && (
          <p className={notice.kind === "ok" ? "text-foam" : "text-spill"}>
            {notice.text} {notice.hash && <TxLink hash={notice.hash} />}
          </p>
        )}
      </div>

      {groups.map((g) => (
        <section key={g.key} aria-labelledby={`group-${retired ? "retired-" : ""}${g.key}`} className="mt-6 first:mt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
            <GroupHeading id={`group-${retired ? "retired-" : ""}${g.key}`} className="font-head text-label font-semibold tracking-[0.08em] text-dim uppercase">
              {g.title} · {g.rows.length}
            </GroupHeading>
            {g.note && <p className="max-w-[60ch] text-small text-dim">{g.note}</p>}
          </div>
          <ol className="mt-3 grid gap-3">
            {g.rows.map((s) => {
              const st = seriesState(s, now);
              const check = checks[s.id];
              const fixed = eventFor(book, "fixed", { series: s.id });
              const voided = eventFor(book, "voided", { series: s.id });
              const covers = coversOf(s);
              return (
                <li key={s.id} id={seriesAnchor(vault, s.id)} className="scroll-mt-6 rounded-2xl border border-rule p-4 sm:p-5">
                  <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                    <div>
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-head text-label font-medium text-dim">
                        <span className="font-semibold text-mist">Series {s.id} ·</span>
                        {!s.isPublic && <span className="rounded-[3px] border border-rule px-1.5 py-0.5">test series</span>}
                        <span>
                          EUR/USD {s.kind} spread · {s.guard ? `checked against ${s.guard.symbol} within ${s.guard.bps} bp` : "no second source"}
                        </span>
                      </p>
                      <p className="mt-1.5 font-head text-[1.15rem] font-bold tabular-nums">{paysWhen(s)}</p>
                      <p className="mt-0.5 font-head text-small font-semibold text-mist tabular-nums">Fixes {stamp(s.expiry)}</p>
                      <p className="mt-1 text-mist">
                        {st === "fixed" && s.fixingPrice != null ? (
                          <>
                            Fixed at <b className="font-semibold text-foam tabular-nums">{s.fixingPrice.toFixed(8)}</b>, the Reflector record for that slot
                            {fixed?.tx && (
                              <>
                                {" "}
                                · <TxLink hash={fixed.tx} label="fix" />
                              </>
                            )}
                          </>
                        ) : st === "void" ? (
                          <>
                            Void: {voided?.reason != null ? voidReason(voided.reason) : "the vault refused the fixing"}. Premiums refunded in full
                            {voided?.tx && (
                              <>
                                {" "}
                                · <TxLink hash={voided.tx} label="void" />
                              </>
                            )}
                          </>
                        ) : retired && st === "selling" ? (
                          "Open until it fixes; no longer offered on this site"
                        ) : (
                          STATE_WORDS[st]
                        )}
                      </p>
                      <p className="mt-1 text-small text-dim">
                        {covers.length} {covers.length === 1 ? "cover" : "covers"}, {eur(s.sold)} sold
                        {!s.isPublic && " · short expiry, created by this project to exercise settlement"}
                      </p>
                      {check && !check.fix && (
                        <p className="mt-2 text-small text-spill">
                          <b className="font-semibold">Refused.</b> {check.reason}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 sm:justify-end">
                      {s.status === "Open" && check?.fix && (
                        <button type="button" disabled={busy !== null} onClick={() => fix(s.id)} className={button}>
                          Fix from the oracle record
                        </button>
                      )}
                      {s.status === "Open" && check && !check.fix && check.canVoid && (
                        <button type="button" disabled={busy !== null} onClick={() => voidIt(s.id)} className={button}>
                          Void and refund premiums
                        </button>
                      )}
                      {st === "selling" && s.isPublic && !retired && (
                        <Link href="/" className={`${button} inline-flex items-center no-underline`}>
                          Buy cover on this series
                        </Link>
                      )}
                    </div>
                  </div>
                  {covers.length > 0 && (
                    <ul className="mt-3 grid gap-1.5 border-t border-rule pt-3 text-small">
                      {covers.map((c) => (
                        <CoverRow key={c.id} c={c} s={s} book={book} busy={busy !== null} onClaim={claim} button={button} />
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

function CoverRow({
  c,
  s,
  book,
  busy,
  onClaim,
  button,
}: {
  c: CoverView;
  s: SeriesView;
  book: Book;
  busy: boolean;
  onClaim: (cover: number, refund: boolean) => void;
  button: string;
}) {
  const claimed = eventFor(book, "claimed", { cover: c.id });
  const refund = s.status === "Void";
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
      <span className="tabular-nums text-mist">
        <Link href={coverHref(book.vaultAddress, c.id)} className="font-semibold text-foam underline decoration-rule underline-offset-4 hover:decoration-mist">
          Cover {c.id}
        </Link>{" "}
        · <span className="font-code">{short(c.owner)}</span>
        {isProjectAccount(c.owner) && " (this project’s test account)"} · {eur(c.notional)} · premium {usd2(c.premium)}
        {c.owed != null && (
          <>
            {" "}
            · {c.claimed ? (refund ? "refunded" : "paid") : refund ? "refund due" : "owed"} {usd7(c.owed)}
          </>
        )}
        {claimed?.tx && (
          <>
            {" "}
            · <TxLink hash={claimed.tx} />
          </>
        )}
      </span>
      {c.owed != null && !c.claimed && (
        <button type="button" disabled={busy} onClick={() => onClaim(c.id, refund)} className={button}>
          {refund ? "Refund the premium" : c.owed > 0 ? `Pay ${usd2(c.owed)}` : "Close (pays nothing)"}
        </button>
      )}
    </li>
  );
}
