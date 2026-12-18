// Everything the first screen shows, read from Stellar testnet in one cached pass. The page
// renders this on the server, so the number, the scene and the receipt are in the first HTML.
// Re-read every five minutes: the oracle publishes one record per 300-second slot.
import { cacheLife } from "next/cache";
import { readCover, readPriceAt, readQuote, readSeries, readVault } from "./chain";
import { CONTRACTS, FEATURED, ORACLE_DECIMALS, PUBLIC_SERIES, SLOT_SECONDS, TOKEN_DECIMALS } from "./network";
import { coverKey, fingerprint, noteId } from "./seed";

const PX = 10 ** ORACLE_DECIMALS;
const UNIT = 10 ** TOKEN_DECIMALS;
const WAD = BigInt("1000000000000000000");

/** How far back the scene reads, and how often. Reflector keeps about 21 hours of records. */
const HISTORY_HOURS = 20;
const HISTORY_STEP = 900;
/** A value unchanged for at least this long is drawn as stale (the contract's frozen rule). */
const STALE_AFTER_SECONDS = 3600;

export type Point = { t: number; price: number; stale: boolean };

export type Snapshot = {
  readAt: string;
  ledger: number;
  vault: { total: number; locked: number; free: number };
  series: {
    id: number;
    strike: number;
    ceiling: number;
    expiry: number;
    sigma: number;
    guardSymbol: string | null;
    guardBps: number | null;
    maxUnchangedSlots: number;
  };
  quote: {
    notional: number;
    premium: number;
    maxPayout: number;
    spot: number;
    spotAt: number;
    costNow: number;
    maxCost: number;
  };
  /** Every series offered to buyers, with its quote for the featured amount: the first screen's choice. */
  options: { id: number; strike: number; ceiling: number; expiry: number; premium: number; maxPayout: number }[];
  history: Point[];
  receipt: {
    /** The vault that holds the cover: the round trip's, which may be a retired vault. */
    vault: string;
    cover: number;
    series: number;
    noteId: string;
    notional: number;
    premium: number;
    maxPayout: number;
    strike: number;
    ceiling: number;
    expiry: number;
    status: string;
    claimed: boolean;
    fixingPrice: number | null;
    fixingAt: number | null;
    payout: number | null;
  };
  contracts: typeof CONTRACTS;
};

const px = (v: bigint) => Number(v) / PX;
const usd = (v: bigint) => Number(v) / UNIT;

/** Runs up to `limit` reads at once. */
async function pool<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

async function readHistory(symbol: string, until: number): Promise<Point[]> {
  const end = until - (until % HISTORY_STEP);
  const slots = Array.from(
    { length: (HISTORY_HOURS * 3600) / HISTORY_STEP + 1 },
    (_, i) => end - (HISTORY_HOURS * 3600) + i * HISTORY_STEP,
  );
  const reads = await pool(slots, 6, (t) => readPriceAt(CONTRACTS.fiatOracle, symbol, t));
  const points = slots
    .map((t, i) => ({ t, value: reads[i].value }))
    .filter((p): p is { t: number; value: { price: bigint; timestamp: bigint } } => p.value != null)
    .map((p) => ({ t: p.t, price: px(p.value.price), raw: p.value.price, stale: false }));
  // Mark every point inside a run of identical values that lasted an hour or more.
  let start = 0;
  for (let i = 1; i <= points.length; i++) {
    if (i === points.length || points[i].raw !== points[start].raw) {
      if (points[i - 1].t - points[start].t >= STALE_AFTER_SECONDS) {
        for (let k = start; k < i; k++) points[k].stale = true;
      }
      start = i;
    }
  }
  return points.map(({ t, price, stale }) => ({ t, price, stale }));
}

export async function readSnapshot(): Promise<Snapshot> {
  "use cache";
  cacheLife({ stale: 60, revalidate: SLOT_SECONDS, expire: 3600 });

  const notional = BigInt(FEATURED.notional) * BigInt(UNIT);
  const [vault, series, quote, cover] = await Promise.all([
    readVault(),
    readSeries(FEATURED.series),
    readQuote(FEATURED.series, notional),
    readCover(FEATURED.receiptCover, FEATURED.receiptVault),
  ]);
  const receiptSeries = await readSeries(cover.value.series, FEATURED.receiptVault);
  const options = await Promise.all(
    PUBLIC_SERIES.map(async (id) => {
      const [sr, qt] = await Promise.all([readSeries(id), readQuote(id, notional)]);
      return {
        id,
        strike: px(sr.value.terms.strike),
        ceiling: px(sr.value.terms.bound),
        expiry: Number(sr.value.terms.expiry),
        premium: usd(qt.value.premium),
        maxPayout: usd(qt.value.max_payout),
      };
    }),
  );
  const history = await readHistory("EUR", Number(quote.value.spot_timestamp));

  const t = series.value.terms;
  const guard = t.guard[0] === "Reflector" && t.guard[1] ? t.guard[1] : null;
  const q = quote.value;
  const rs = receiptSeries.value;
  const rStatus = rs.status[0];
  const c = cover.value;
  const payout =
    rStatus === "Fixed" ? Number((c.notional * rs.payout_per_unit) / WAD) / UNIT : rStatus === "Void" ? usd(c.premium) : null;
  const id = noteId(
    fingerprint(coverKey(FEATURED.receiptVault, FEATURED.receiptCover, c.series, px(rs.terms.strike), px(rs.terms.bound), Number(rs.terms.expiry), usd(c.notional))),
  );

  return {
    readAt: new Date().toISOString(),
    ledger: Math.max(vault.ledger, quote.ledger),
    vault: { total: usd(vault.value.total_assets), locked: usd(vault.value.locked), free: usd(vault.value.free_assets) },
    series: {
      id: FEATURED.series,
      strike: px(t.strike),
      ceiling: px(t.bound),
      expiry: Number(t.expiry),
      sigma: Number(t.sigma) / 1e18,
      guardSymbol: guard ? guard.asset[1] : null,
      guardBps: guard ? guard.max_divergence_bps : null,
      maxUnchangedSlots: t.max_unchanged_slots,
    },
    quote: {
      notional: FEATURED.notional,
      premium: usd(q.premium),
      maxPayout: usd(q.max_payout),
      spot: px(q.spot),
      spotAt: Number(q.spot_timestamp),
      costNow: FEATURED.notional * px(q.spot),
      maxCost: FEATURED.notional * px(t.strike) + usd(q.premium),
    },
    options,
    history,
    receipt: {
      vault: FEATURED.receiptVault,
      cover: FEATURED.receiptCover,
      series: c.series,
      noteId: id,
      notional: usd(c.notional),
      premium: usd(c.premium),
      maxPayout: usd(c.max_payout),
      strike: px(rs.terms.strike),
      ceiling: px(rs.terms.bound),
      expiry: Number(rs.terms.expiry),
      status: rStatus,
      claimed: c.claimed,
      fixingPrice: rStatus === "Fixed" ? px(rs.fixing_price) : null,
      fixingAt: rStatus === "Fixed" ? Number(rs.fixing_timestamp) : null,
      payout,
    },
    contracts: CONTRACTS,
  };
}
