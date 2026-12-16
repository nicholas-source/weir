import { describe, expect, test } from "vitest";
import { explain, voidReason } from "./errors";

describe("the vault's refusals, in words", () => {
  test("a frozen feed is explained, not shown as a code", () => {
    expect(explain("HostError: Error(Contract, #18)")).toMatch(/repeated the same value for over an hour/);
  });
  test("a premium above the buyer's limit says what to do", () => {
    expect(explain("Error(Contract, #11)")).toMatch(/Review the new quote and try again/);
  });
  test("a declined signature sends nothing", () => expect(explain("User declined the request")).toBe("The wallet didn't sign. Nothing was sent."));
  test("a void's reason code reads as what happened (series 2 was voided with 18)", () => {
    expect(voidReason(18)).toBe("the oracle repeated one value for over an hour");
    expect(voidReason(99)).toBe("the vault refused the fixing (contract error #99)");
  });
});
