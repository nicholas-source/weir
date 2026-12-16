import { describe, expect, test } from "vitest";
import { rate, stamp, usd2, usd2down, usd7 } from "./format";

describe("money is never overstated", () => {
  test("a payout of 5.9994654 shows as $5.99, not $6.00", () => {
    expect(usd2down(5.9994654)).toBe("$5.99");
    expect(usd2(5.9994654)).toBe("$6.00");
  });
  test("whole cents survive floating point", () => {
    expect(usd2down(0.29)).toBe("$0.29");
    expect(usd2down(5.28)).toBe("$5.28");
  });
  test("exact amounts keep all seven decimals", () => expect(usd7(5.2866820)).toBe("$5.2866820"));
});

describe("times and rates", () => {
  test("every time is UTC, matching the oracle's slots", () => expect(stamp(1797420300)).toBe("Wed 16 Dec, 11:25 UTC"));
  test("rates keep four places by default", () => expect(rate(1.18)).toBe("1.1800"));
});
