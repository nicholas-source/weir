import { describe, expect, test } from "vitest";
import { FIX_WINDOW, owedUnits, paysWhen, seriesState, type SeriesView } from "./book";

// Real covers on the testnet vault, from the evidence captures (docs/evidence/).
const cover0 = { notional: BigInt("100000000000"), maxPayout: BigInt("500000000"), premium: BigInt("62101128") };

describe("what a cover is owed: the contract's arithmetic", () => {
  test("cover 0, fixed at 1.07539948, was owed exactly what its claim paid (E-007)", () => {
    expect(owedUnits("Fixed", cover0.notional, BigInt("599484023320000"), cover0.maxPayout, cover0.premium)).toBe(BigInt("59948402"));
  });

  test("cover 5, fixed at 1.07329995, was owed exactly what its claim paid (E-013)", () => {
    expect(owedUnits("Fixed", cover0.notional, BigInt("599946549660000"), cover0.maxPayout, cover0.premium)).toBe(BigInt("59994654"));
  });

  test("a fixing above the ceiling pays the maximum, never more", () => {
    expect(owedUnits("Fixed", cover0.notional, BigInt("900000000000000000"), cover0.maxPayout, cover0.premium)).toBe(cover0.maxPayout);
  });

  test("a fixing at or below the strike pays nothing", () => {
    expect(owedUnits("Fixed", cover0.notional, BigInt(0), cover0.maxPayout, cover0.premium)).toBe(BigInt(0));
  });

  test("a void series refunds the premium in full (cover 4, E-011)", () => {
    expect(owedUnits("Void", cover0.notional, BigInt(0), cover0.maxPayout, BigInt("52866820"))).toBe(BigInt("52866820"));
  });

  test("an open series owes nothing yet", () => {
    expect(owedUnits("Open", cover0.notional, BigInt(0), cover0.maxPayout, cover0.premium)).toBeNull();
  });
});

const series = (over: Partial<SeriesView> = {}): SeriesView => ({
  id: 1,
  kind: "call",
  strike: 1.0808,
  ceiling: 1.18,
  expiry: 1_800_021_600,
  sigma: 0.06,
  guard: { symbol: "EURC", bps: 30 },
  maxUnchangedSlots: 12,
  sold: 0,
  premiums: 0,
  locked: 0,
  status: "Open",
  fixingPrice: null,
  isPublic: true,
  ...over,
});

describe("where a series stands", () => {
  const e = series().expiry;
  test("sells until five minutes before its fixing", () => expect(seriesState(series(), e - 301)).toBe("selling"));
  test("stops selling in the last five minutes", () => expect(seriesState(series(), e - 60)).toBe("closed"));
  test("awaits its fixing once expired", () => expect(seriesState(series(), e + 10)).toBe("awaiting"));
  test("can only be voided after the 12-hour fix window", () => expect(seriesState(series(), e + FIX_WINDOW + 1)).toBe("lapsed"));
  test("fixed and void are final", () => {
    expect(seriesState(series({ status: "Fixed" }), e - 999)).toBe("fixed");
    expect(seriesState(series({ status: "Void" }), e + 999)).toBe("void");
  });
});

describe("a series in plain words", () => {
  test("a call spread pays above its strike, up to its ceiling", () => {
    expect(paysWhen(series())).toBe("Pays if EUR/USD fixes above 1.0808, up to 1.1800");
  });
  test("a put spread mirrors it", () => {
    expect(paysWhen(series({ kind: "put", strike: 1.07, ceiling: 1.05 }))).toBe("Pays if EUR/USD fixes below 1.0700, down to 1.0500");
  });
});
