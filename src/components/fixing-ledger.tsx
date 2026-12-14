"use client";

import { useCallback, useEffect, useState } from "react";
import { precheck, readCover, readSeries, readSeriesCount, type Cover, type Series } from "@/lib/chain";
import { explain } from "@/lib/errors";
import { rate, short, stamp, usd2, usd7 } from "@/lib/format";
import { WalletPicker, useWallet } from "./wallet-context";

const UNIT = 1e7;
const PX = 1e14;
const FIX_WINDOW = 12 * 3600;

type Row = {
  id: number;
  s: Series;
  covers: { id: number; c: Cover }[];
  /** For an expired open series: whether fix would succeed, and if not, why, and whether void would. */
  check?: { fix: true } | { fix: false; reason: string; canVoid: boolean };
};

function stateOf(r: Row, now: number): string {
  const st = r.s.status[0];
  if (st === "Fixed") return `Fixed at ${(Number(r.s.fixing_price) / PX).toFixed(8)}`;
  if (st === "Void") return "Void · premiums refundable";
  const exp = Number(r.s.terms.expiry);
  if (now < exp) return "Selling cover";
  return now > exp + FIX_WINDOW ? "Fix window closed" : "Awaiting its fixing";
}

/** Every series in the vault, in the notation of a tide table: what fixes when, at what, and who is
 *  owed. Fixing, voiding and claiming are open to anyone, as in the contract. */
export function FixingLedger() {
  const { address, loadWallets } = useWallet();
  const [rows, setRows] = useState<Row[] | null>(null);
  // Set from the same moment the chain was read; nothing time-dependent renders before then.
  const [now, setNow] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string; hash?: string } | null>(null);
  const [wantWallet, setWantWallet] = useState(false);

  const load = useCallback(async () => {
    const t = Math.floor(Date.now() / 1000);
    const count = (await readSeriesCount()).value;
    const series = await Promise.all(Array.from({ length: count }, (_, i) => readSeries(i).then((r) => r.value)));
    const covers: { id: number; c: Cover }[] = [];
    for (let i = 0; i < 500; i++) {
      try {
        covers.push({ id: i, c: (await readCover(i)).value });
      } catch {
        break;
      }
    }
    const out: Row[] = await Promise.all(
      series.map(async (s, id) => {
        const row: Row = { id, s, covers: covers.filter((x) => x.c.series === id) };
        if (s.status[0] === "Open" && t >= Number(s.terms.expiry)) {
          try {
            await precheck("fix", id);
            row.check = { fix: true };
          } catch (e) {
            const reason = explain(e instanceof Error ? e.message : String(e));
            const canVoid = await precheck("void", id).then(
              () => true,
              () => false,
            );
            row.check = { fix: false, reason, canVoid };
          }
        }
        return row;
      }),
    );
    return { rows: out.reverse(), t };
  }, []);

  const refresh = useCallback(async () => {
    const r = await load();
    setRows(r.rows);
    setNow(r.t);
  }, [load]);

  useEffect(() => {
    let live = true;
    load()
      .then((r) => {
        if (live) {
          setRows(r.rows);
          setNow(r.t);
        }
      })
      .catch((e) => live && setNotice({ kind: "err", text: explain(e instanceof Error ? e.message : String(e)) }));
    return () => {
      live = false;
    };
  }, [load]);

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
      setNotice({ kind: "err", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  };

  const fix = (id: number) =>
    act("Fixing from the oracle record…", async (a) => (await import("@/lib/tx")).fixSeries(a, id), `Series ${id} fixed from its oracle record.`);
  const voidIt = (id: number) =>
    act("Voiding the series…", async (a) => (await import("@/lib/tx")).voidSeries(a, id), `Series ${id} is void; every premium can be refunded.`);
  const claim = (cover: number, refund: boolean) =>
    act(
      refund ? "Refunding the premium…" : "Paying the cover…",
      async (a) => (await import("@/lib/tx")).claimCover(a, cover),
      refund ? `Cover ${cover}: premium refunded to its owner.` : `Cover ${cover}: paid to its owner.`,
    );

  const button =
    "min-h-11 rounded-lg border border-foam px-4 font-head text-small font-bold text-foam disabled:opacity-50 hover:bg-[oklch(0.33_0.035_200)]";

  return (
    <section aria-labelledby="ledger-h" className="border-t border-rule pt-[clamp(2rem,5vw,4rem)] pb-[clamp(2rem,4vw,3rem)]">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="ledger-h" className="font-head text-h2 font-bold tracking-[-0.02em]">
          The fixing ledger
        </h2>
        <p className="max-w-[52ch] text-small text-mist">
          Every series in the vault. Anyone can fix one from its oracle record after expiry, void it when the record is refused, and pay
          out its covers. The vault decides; this page only asks.
        </p>
      </div>

      {wantWallet && !address && (
        <div className="mt-5 rounded-2xl border border-rule bg-river-raised p-4 sm:p-5">
          <WalletPicker label="Connect a testnet wallet to send this" />
        </div>
      )}

      <div aria-live="polite" className="mt-4 min-h-6 text-small">
        {busy && <p className="text-mist">{busy}</p>}
        {notice && (
          <p className={notice.kind === "ok" ? "text-foam" : "text-spill"}>
            {notice.text}{" "}
            {notice.hash && (
              <a className="underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/tx/${notice.hash}`}>
                {notice.hash.slice(0, 8)}…
              </a>
            )}
          </p>
        )}
      </div>

      {!rows && <p className="mt-4 text-mist">Reading the vault&rsquo;s series from testnet…</p>}
      {rows && (
        <ol className="mt-4 grid gap-3">
          {rows.map((r) => {
            const t = r.s.terms;
            const status = r.s.status[0];
            const kind = t.kind[0] === "Call" ? "call" : "put";
            return (
              <li key={r.id} className="rounded-2xl border border-rule p-4 sm:p-5">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                  <div>
                    <p className="font-head text-label font-semibold tracking-[0.06em] text-dim uppercase">
                      Series {r.id} · EUR/USD {kind} · {t.guard[0] === "Reflector" ? `guarded by ${t.guard[1]?.asset[1]} within ${t.guard[1]?.max_divergence_bps} bp` : "no second source"}
                    </p>
                    <p className="mt-1 font-head text-[1.15rem] font-bold tabular-nums">
                      {rate(Number(t.strike) / PX)} → {rate(Number(t.bound) / PX)} · fixes {stamp(Number(t.expiry))}
                    </p>
                    <p className="mt-1 text-mist">
                      {stateOf(r, now)} · {r.covers.length} {r.covers.length === 1 ? "cover" : "covers"}, €{(Number(r.s.sold) / UNIT).toLocaleString("en-US")} sold
                    </p>
                    {r.check && !r.check.fix && <p className="mt-2 text-small text-spill">The vault refuses to fix: {r.check.reason}</p>}
                  </div>
                  <div className="flex flex-wrap gap-2 sm:justify-end">
                    {status === "Open" && r.check?.fix && (
                      <button type="button" disabled={busy !== null} onClick={() => fix(r.id)} className={button}>
                        Fix from the oracle record
                      </button>
                    )}
                    {status === "Open" && r.check && !r.check.fix && r.check.canVoid && (
                      <button type="button" disabled={busy !== null} onClick={() => voidIt(r.id)} className={button}>
                        Void and refund premiums
                      </button>
                    )}
                  </div>
                </div>
                {r.covers.length > 0 && (
                  <ul className="mt-3 grid gap-1 border-t border-rule pt-3 text-small">
                    {r.covers.map(({ id, c }) => {
                      const owed =
                        status === "Fixed"
                          ? Math.min(Number((c.notional * r.s.payout_per_unit) / BigInt("1000000000000000000")) / UNIT, Number(c.max_payout) / UNIT)
                          : status === "Void"
                            ? Number(c.premium) / UNIT
                            : null;
                      return (
                        <li key={id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                          <span className="tabular-nums text-mist">
                            Cover {id} · <span className="font-code">{short(c.owner)}</span> · €{(Number(c.notional) / UNIT).toLocaleString("en-US")} · premium{" "}
                            {usd2(Number(c.premium) / UNIT)}
                            {owed != null && <> · {status === "Void" ? "refund" : "payout"} {usd7(owed)}</>}
                            {c.claimed && " · settled"}
                          </span>
                          {owed != null && !c.claimed && (
                            <button type="button" disabled={busy !== null} onClick={() => claim(id, status === "Void")} className={button}>
                              {status === "Void" ? "Refund the premium" : owed > 0 ? `Pay ${usd2(owed)}` : "Close (pays nothing)"}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
