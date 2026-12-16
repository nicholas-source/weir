import { describe, expect, test } from "vitest";
import { premiumLimit } from "./buy-command";

// A terminal buy once carried --max_premium 0 and was always refused (contract error #11).
describe("the terminal buy's premium limit", () => {
  test("covers the live quote with 2% headroom", () => {
    expect(premiumLimit(173.3678118)).toBe(BigInt(Math.ceil(173.3678118 * 1.02 * 1e7)));
    expect(premiumLimit(173.3678118) >= BigInt(1733678118)).toBe(true);
  });
  test("is never zero for a real quote", () => expect(premiumLimit(0.0000001) > BigInt(0)).toBe(true));
});
