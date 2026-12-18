// The vault's book: every series, every cover, and the transactions that settled them. Read the
// same way on the server (cached, so pages arrive complete) and in the browser (live, after an
// action). Series and covers are contract reads; the settlement history is the vault's own
// events, as indexed by stellar.expert, with each event's transaction found through Horizon.
import { xdr, scValToNative } from "@stellar/stellar-sdk";
import { readCover, readLastPrice, readSeries, readSeriesCount, readVault, type Cover, type Series } from "./chain";
import { CONTRACTS, ORACLE_DECIMALS, PUBLIC_SERIES, RETIRED, TOKEN_DECIMALS } from "./network";

const PX = 10 ** ORACLE_DECIMALS;
const UNIT = 10 ** TOKEN_DECIMALS;
const WAD = BigInt("1000000000000000000");
const EXPLORER_API = "https://api.stellar.expert/explorer/testnet";
const HORIZON = "https://horizon-testnet.stellar.org";
/** After expiry the contract accepts a fix for this long (cover.rs FIX_WINDOW_SECONDS). */
export const FIX_WINDOW = 12 * 3600;

export type SeriesStatus = "Open" | "Fixed" | "Void";

export type SeriesView = {
  id: number;
  kind: "call" | "put";
  strike: number;
  ceiling: number;
  expiry: number;
  sigma: number;
  guard: { symbol: string; bps: number } | null;
  maxUnchangedSlots: number;
  /** EUR of cover sold, and USDC of premiums taken and payout locked. */
  sold: number;
  premiums: number;
  locked: number;
  status: SeriesStatus;
  fixingPrice: number | null;
  /** A series offered to buyers; every other series was created to exercise settlement. */
  isPublic: boolean;
};

export type CoverView = {
  id: number;
  series: number;
  owner: string;
  notional: number;
  premium: number;
  maxPayout: number;
  claimed: boolean;
  /** What the cover is owed now: its payout once fixed, its premium once void, else null. */
  owed: number | null;
};

export type BookEvent = {
  kind: "created" | "bought" | "fixed" | "voided" | "claimed" | "deposit" | "withdraw";
  ts: number;
  tx: string | null;
  series?: number;
  cover?: number;
  who?: string;
  /** For a void: the contract error code that refused the fixing. */
  reason?: number;
  /** For a claim: the amount paid, and whether it was a refund. For a deposit or withdrawal: the USDC moved. */
  amount?: number;
  refund?: boolean;
};

export type Book = {
  /** The vault this book was read from: the current one, or a retired one. */
  vaultAddress: string;
  readAt: number;
  ledger: number;
  vault: { total: number; locked: number; free: number };
  /** The fiat oracle's latest EUR/USD record, or null if it has none. */
  spot: { price: number; at: number } | null;
  series: SeriesView[];
  covers: CoverView[];
  /** Newest first. Empty when the indexer can't be reached; the rest of the book still stands. */
  events: BookEvent[];
};

export function seriesView(id: number, s: Series, publicIds: readonly number[] = PUBLIC_SERIES): SeriesView {
  const t = s.terms;
  const g = t.guard[0] === "Reflector" && t.guard[1] ? t.guard[1] : null;
  const status = s.status[0] as SeriesStatus;
  return {
    id,
    kind: t.kind[0] === "Call" ? "call" : "put",
    strike: Number(t.strike) / PX,
    ceiling: Number(t.bound) / PX,
    expiry: Number(t.expiry),
    sigma: Number(t.sigma) / 1e18,
    guard: g ? { symbol: g.asset[1], bps: g.max_divergence_bps } : null,
    maxUnchangedSlots: t.max_unchanged_slots,
    sold: Number(s.sold) / UNIT,
    premiums: Number(s.premiums) / UNIT,
    locked: Number(s.locked) / UNIT,
    status,
    fixingPrice: status === "Fixed" ? Number(s.fixing_price) / PX : null,
    isPublic: publicIds.includes(id),
  };
}

/** What a cover is owed, in stroops, by the contract's own arithmetic: once fixed, notional × payout
 *  per unit (18 decimals) rounded down and capped at the maximum payout; once void, its premium. */
export function owedUnits(status: string, notional: bigint, payoutPerUnit: bigint, maxPayout: bigint, premium: bigint): bigint | null {
  if (status === "Fixed") {
    const fixed = (notional * payoutPerUnit) / WAD;
    return fixed < maxPayout ? fixed : maxPayout;
  }
  return status === "Void" ? premium : null;
}

export function coverView(id: number, c: Cover, s: Series): CoverView {
  const units = owedUnits(s.status[0], c.notional, s.payout_per_unit, c.max_payout, c.premium);
  const owed = units == null ? null : Number(units) / UNIT;
  return {
    id,
    series: c.series,
    owner: c.owner,
    notional: Number(c.notional) / UNIT,
    premium: Number(c.premium) / UNIT,
    maxPayout: Number(c.max_payout) / UNIT,
    claimed: c.claimed,
    owed,
  };
}

/** Reads covers 0, 1, 2… in batches until the first id that doesn't exist. */
async function readAllCovers(vault: string): Promise<{ id: number; c: Cover }[]> {
  const out: { id: number; c: Cover }[] = [];
  for (let start = 0; start < 2000; start += 4) {
    const batch = await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        readCover(start + i, vault).then(
          (r) => ({ id: start + i, c: r.value }),
          () => null,
        ),
      ),
    );
    for (const b of batch) {
      if (!b) return out;
      out.push(b);
    }
  }
  return out;
}

type RawEvent = { id: string; ts: number; topics: string[]; bodyXdr: string };

const KINDS: Record<string, BookEvent["kind"]> = {
  series_created: "created",
  cover_bought: "bought",
  series_fixed: "fixed",
  series_voided: "voided",
  claimed: "claimed",
  deposit: "deposit",
  withdraw: "withdraw",
};

/** The transaction that carried an event: the event id begins with its operation id. */
async function txOf(eventId: string): Promise<string | null> {
  const op = eventId.split("-")[0].replace(/^0+/, "");
  const r = await fetch(`${HORIZON}/operations/${op}`);
  if (!r.ok) return null;
  return ((await r.json()) as { transaction_hash?: string }).transaction_hash ?? null;
}

async function readEvents(vault: string): Promise<BookEvent[]> {
  const raw: RawEvent[] = [];
  let url: string | null = `${EXPLORER_API}/contract/${vault}/events?order=asc&limit=200`;
  for (let page = 0; url && page < 20; page++) {
    const r: Response = await fetch(url);
    if (!r.ok) throw new Error(`stellar.expert events: HTTP ${r.status}`);
    const j = (await r.json()) as { _embedded: { records: RawEvent[] }; _links: { next?: { href: string } } };
    raw.push(...j._embedded.records);
    url = j._embedded.records.length === 200 && j._links.next ? `https://api.stellar.expert${j._links.next.href}` : null;
  }
  const events = raw
    .filter((e) => KINDS[e.topics[0]])
    .map((e): BookEvent & { id: string } => {
      const kind = KINDS[e.topics[0]];
      const body = scValToNative(xdr.ScVal.fromXdr(e.bodyXdr, "base64")) as Record<string, unknown>;
      const ev: BookEvent & { id: string } = { id: e.id, kind, ts: e.ts, tx: null };
      if (kind === "created" || kind === "fixed" || kind === "voided") ev.series = Number(e.topics[1]);
      if (kind === "bought") {
        ev.series = Number(e.topics[1]);
        ev.who = e.topics[2];
        ev.cover = Number(body.cover);
      }
      if (kind === "claimed") {
        ev.cover = Number(e.topics[1]);
        ev.who = e.topics[2];
        ev.amount = Number(body.amount as bigint) / UNIT;
        ev.refund = Boolean(body.refund);
      }
      if (kind === "voided") ev.reason = Number(body.reason);
      if (kind === "deposit" || kind === "withdraw") {
        ev.who = e.topics[1];
        if (body.assets != null) ev.amount = Number(body.assets as bigint) / UNIT;
      }
      return ev;
    });
  // Every event's transaction is linked from the pages; look them up a few at a time.
  const wanted = events;
  for (let i = 0; i < wanted.length; i += 6) {
    await Promise.all(
      wanted.slice(i, i + 6).map(async (e) => {
        e.tx = await txOf(e.id).catch(() => null);
      }),
    );
  }
  return events.reverse().map((e) => {
    const { id, ...rest } = e;
    void id;
    return rest;
  });
}

/** The whole book of a vault, the current one by default. `withEvents: false` skips the indexer,
 *  for a quick refresh after an action. */
export async function loadBook({ withEvents = true, vault: address = CONTRACTS.vault } = {}): Promise<Book> {
  const publicIds = RETIRED && address === RETIRED.vault ? RETIRED.public_series : PUBLIC_SERIES;
  const [vault, count, last] = await Promise.all([readVault(address), readSeriesCount(address), readLastPrice(CONTRACTS.fiatOracle, "EUR")]);
  const [series, covers, events] = await Promise.all([
    Promise.all(Array.from({ length: count.value }, (_, i) => readSeries(i, address).then((r) => r.value))),
    readAllCovers(address),
    withEvents ? readEvents(address).catch(() => [] as BookEvent[]) : Promise.resolve([] as BookEvent[]),
  ]);
  return {
    vaultAddress: address,
    readAt: Math.floor(Date.now() / 1000),
    ledger: Math.max(vault.ledger, count.ledger),
    vault: {
      total: Number(vault.value.total_assets) / UNIT,
      locked: Number(vault.value.locked) / UNIT,
      free: Number(vault.value.free_assets) / UNIT,
    },
    spot: last.value ? { price: Number(last.value.price) / PX, at: Number(last.value.timestamp) } : null,
    series: series.map((s, i) => seriesView(i, s, publicIds)),
    covers: covers.map(({ id, c }) => coverView(id, c, series[c.series])),
    events,
  };
}

/** Where a series stands, in the ledger's words. */
export function seriesState(s: SeriesView, now: number): "selling" | "closed" | "awaiting" | "lapsed" | "fixed" | "void" {
  if (s.status === "Fixed") return "fixed";
  if (s.status === "Void") return "void";
  if (now < s.expiry - 300) return "selling";
  if (now < s.expiry) return "closed";
  return now > s.expiry + FIX_WINDOW ? "lapsed" : "awaiting";
}

export const eventFor = (b: Book, kind: BookEvent["kind"], key: { series?: number; cover?: number }) =>
  b.events.find((e) => e.kind === kind && (key.series == null || e.series === key.series) && (key.cover == null || e.cover === key.cover));

/** A series' protection in plain words: when it pays, and up to where. */
export function paysWhen(s: Pick<SeriesView, "kind" | "strike" | "ceiling">, digits = 4): string {
  const k = s.strike.toFixed(digits);
  const c = s.ceiling.toFixed(digits);
  return s.kind === "call" ? `Pays if EUR/USD fixes above ${k}, up to ${c}` : `Pays if EUR/USD fixes below ${k}, down to ${c}`;
}
