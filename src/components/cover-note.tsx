import { stamp, usd2, usd2down, usd7, eur, rate, short } from "@/lib/format";
import { coverKey, fingerprint, noteId as toNoteId } from "@/lib/seed";
import type { Snapshot } from "@/lib/snapshot";

/** Deterministic bytes from the cover's terms: the guilloché and seal are drawn from them, so two
 *  covers never print alike and the same cover always prints the same. */
function bytes(seed: string) {
  const hex = fingerprint(seed);
  return (i: number) => parseInt(hex.slice((i * 2) % 64, ((i * 2) % 64) + 2), 16);
}

function Guilloche({ seed }: { seed: string }) {
  const b = bytes(seed);
  const f1 = 3 + (b(0) % 4);
  const f2 = 7 + (b(1) % 5);
  const ph = b(2) / 40;
  const paths = Array.from({ length: 30 }, (_, k) => {
    let d = "";
    for (let x = 0; x <= 700; x += 3) {
      const u = (x / 700) * Math.PI * 2;
      const y = 42 + Math.sin(u * f1 + k * 0.21 + ph) * 24 * Math.cos(u * 0.5 + k * 0.07) + Math.sin(u * f2 - k * 0.33) * 7;
      d += `${x ? "L" : "M"}${x} ${y.toFixed(2)}`;
    }
    return d;
  });
  return (
    <svg viewBox="0 0 700 84" preserveAspectRatio="none" className="note-guilloche block h-[clamp(56px,9vw,84px)] w-full" aria-hidden="true">
      {paths.map((d, k) => (
        <path key={k} d={d} fill="none" stroke={k % 3 ? "var(--color-seal)" : "var(--color-crest)"} strokeWidth="0.38" opacity={k % 3 ? 0.75 : 0.6} />
      ))}
    </svg>
  );
}

function Seal({ amount, label, word }: { amount: string; label: string; word: string }) {
  const ring = `${label} · ${label} ·`;
  return (
    <svg viewBox="0 0 200 200" className="note-seal h-auto w-[clamp(132px,22vw,170px)] justify-self-center" aria-hidden="true">
      {Array.from({ length: 48 }, (_, k) => (
        <ellipse key={k} cx="100" cy="100" rx="62" ry="22" transform={`rotate(${k * 3.75} 100 100)`} fill="none" stroke="var(--color-seal)" strokeWidth="0.32" opacity="0.8" />
      ))}
      <circle cx="100" cy="100" r="94" fill="none" stroke="var(--color-seal)" strokeWidth="1.2" />
      <circle cx="100" cy="100" r="80" fill="none" stroke="var(--color-seal)" strokeWidth="0.5" />
      <path id="seal-ring" d="M100 13a87 87 0 1 1 -0.1 0" fill="none" />
      <text fontSize="8.4" fill="var(--color-seal)" letterSpacing="1.2" className="font-head" fontWeight="700">
        <textPath href="#seal-ring">{ring}</textPath>
      </text>
      <circle cx="100" cy="100" r="37" fill="var(--color-paper)" stroke="var(--color-seal)" strokeWidth="0.8" />
      <text x="100" y="98" textAnchor="middle" fontSize="20" fontWeight="800" fill="var(--color-ink)" className="font-head">
        {amount}
      </text>
      <text x="100" y="118" textAnchor="middle" fontSize="13" fill="var(--color-ink-soft)" className="font-read">
        {word}
      </text>
    </svg>
  );
}


/** What the seal states, by the cover's state: the money locked, owed, paid or refunded. */
function sealFor(r: NoteData, state: string) {
  if (state === "Void · refunded") return { amount: usd2down(r.premium), word: r.claimed ? "refunded" : "refundable", label: `VOID · ${usd7(r.premium)} PREMIUM REFUNDED` };
  if (state === "Paid") return { amount: usd2down(r.payout ?? 0), word: "paid", label: `PAID · ${usd7(r.payout ?? 0)} FROM THE VAULT` };
  if (state === "Fixed") return { amount: usd2down(r.payout ?? 0), word: "owed", label: `FIXED · ${usd7(r.payout ?? 0)} OWED BY THE VAULT` };
  return { amount: usd2(r.maxPayout), word: "locked", label: `FUNDED · ${usd7(r.maxPayout)} LOCKED IN THE VAULT` };
}

export type NoteData = {
  vault: string;
  cover: number;
  series: number;
  notional: number;
  premium: number;
  maxPayout: number;
  strike: number;
  ceiling: number;
  expiry: number;
  status: string;
  claimed: boolean;
  fixingPrice: number | null;
  payout: number | null;
};

/** An exact amount, printed the way a cheque prints fine detail: dollars and cents at full weight,
 *  then the remaining stroops (USDC has seven decimals) small and light. Never rounded. */
function Exact({ v }: { v: number }) {
  const [whole, frac] = v.toFixed(7).split(".");
  return (
    <span className="tabular-nums">
      <span className="sr-only">{`${v.toFixed(7)} dollars`}</span>
      <span aria-hidden="true">
        {`$${Number(whole).toLocaleString("en-US")}.${frac.slice(0, 2)}`}
        <span className="text-[0.72em] font-normal text-ink-soft">{frac.slice(2)}</span>
      </span>
    </span>
  );
}

/** A cover from the vault, printed from its own terms. Pure: renders on the server or in the browser.
 *  `minted` plays the note's arrival once: used only where a buy has just confirmed. */
export function CoverNoteView({ r, footer, level = 3, minted = false }: { r: NoteData; footer?: React.ReactNode; level?: 2 | 3; minted?: boolean }) {
  const Title = level === 2 ? "h2" : "h3";
  const seed = coverKey(r.vault, r.cover, r.series, r.strike, r.ceiling, r.expiry, r.notional);
  const id = toNoteId(fingerprint(seed));
  const state = r.status === "Void" ? "Void · refunded" : r.status === "Fixed" ? (r.claimed ? "Paid" : "Fixed") : "Funded";
  const micro = `WEIR COVER ${id} · EUR/USD ${rate(r.strike)}–${rate(r.ceiling)} · ${r.notional} EUR · FIX ${new Date(r.expiry * 1000).toISOString().slice(0, 16)}Z · `;

  return (
    <article data-minted={minted || undefined} className="relative overflow-hidden rounded-[4px] bg-paper p-[clamp(1.1rem,3vw,2.1rem)] text-ink shadow-[0_30px_60px_-30px_black]">
      {/* microtext border */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-[6px] border border-[oklch(0.42_0.06_200_/_0.55)]">
        {(["top-0", "bottom-0"] as const).map((pos) => (
          <svg key={pos} className={`absolute left-0 ${pos} h-[7px] w-full`} aria-hidden="true">
            <text x="0" y="5.5" fontSize="5" letterSpacing="0.3" fill="var(--color-seal)" opacity="0.8" className="font-code">
              {micro.repeat(12)}
            </text>
          </svg>
        ))}
      </div>
      <Guilloche seed={seed} />
      <div className="mt-3.5 flex items-baseline justify-between gap-4 font-head text-label font-semibold uppercase tracking-[0.08em] text-ink-soft">
        <span>Cover note · EUR/USD</span>
        <code className="font-code normal-case tracking-normal">No. {id}</code>
      </div>
      <Title className="mt-2 max-w-[24ch] font-read text-note-title font-semibold">
        Protection on {eur(r.notional)} from {rate(r.strike)} to {rate(r.ceiling)}
      </Title>
      <div className="mt-4 grid items-end gap-5 sm:grid-cols-[minmax(0,1fr)_auto]">
        <dl className="grid grid-cols-[minmax(7.5rem,auto)_1fr] tabular-nums">
          {(
            [
              [r.status === "Fixed" ? "Fixed at" : r.status === "Void" ? "Fixing slot" : "Fixes at", stamp(r.expiry)],
              ["Fixing", r.fixingPrice != null ? r.fixingPrice.toFixed(8) : r.status === "Void" ? "refused" : "—"],
              ["Premium paid", <Exact key="premium" v={r.premium} />],
              ["Most it pays", usd2(r.maxPayout)],
              [r.status === "Void" ? "Refunded" : "Paid out", r.payout != null && r.claimed ? <Exact key="out" v={r.payout} /> : "—"],
            ] as [string, React.ReactNode][]
          ).map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="border-b border-[oklch(0.86_0.02_85)] py-2 text-ink-soft">{k}</dt>
              <dd className="border-b border-[oklch(0.86_0.02_85)] py-2 text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <Seal {...sealFor(r, state)} />
      </div>
      {/* The note's life as a printed line, not buttons: the path a cover takes, with where it stands now. */}
      <ol aria-label="Cover state" className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 font-head text-label font-semibold tracking-[0.04em] uppercase">
        {(state === "Void · refunded" ? ["Funded", "Void · refunded"] : ["Funded", "Fixed", "Paid"]).map((st, i, all) => {
          const reached = all.indexOf(state) >= i;
          return (
            <li key={st} aria-current={st === state ? "step" : undefined} className="flex items-center gap-2">
              <span className={st === state ? "text-seal underline decoration-2 underline-offset-4" : reached ? "text-ink-soft" : "text-ink-soft/50"}>
                {st}
              </span>
              {i < all.length - 1 && <span aria-hidden="true" className="text-ink-soft/50">→</span>}
            </li>
          );
        })}
      </ol>
      <p className="mt-4 text-small text-ink-soft">
        Cover {r.cover} on series {r.series} of vault{" "}
        <a className="font-code underline underline-offset-4" href={`https://stellar.expert/explorer/testnet/contract/${r.vault}`}>
          {short(r.vault)}
        </a>
        , read from Stellar testnet.{" "}
        {r.fixingPrice != null
          ? `The fixing is the Reflector record for ${stamp(r.expiry)}; the payout is ${eur(r.notional)} × (${Math.min(r.fixingPrice, r.ceiling).toFixed(8)} − ${rate(r.strike)}).`
          : r.status === "Void"
            ? `The vault refused the Reflector record for ${stamp(r.expiry)}, so the series is void and the premium ${r.claimed ? "was refunded" : "can be refunded"} in full.`
            : `It fixes from the Reflector record for ${stamp(r.expiry)}.`}
      </p>
      {footer}
    </article>
  );
}

/** The receipt on the first screen: cover 0 from the testnet round trip. */
export function CoverNote({ s }: { s: Snapshot }) {
  const r = s.receipt;
  return <CoverNoteView r={{ ...r, vault: s.contracts.vault }} />;
}
