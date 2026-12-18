import { expect, test } from "vitest";
import { FEATURED } from "./network";
import { coverKey, fingerprint, noteId } from "./seed";

// The note number printed on cover 0 is derived from its terms, so anyone can rebuild it.
test("cover 0 always prints as note c414·c482·4195", () => {
  expect(noteId(fingerprint(coverKey(FEATURED.receiptVault, 0, 0, 1.0748, 1.0798, 1797274200, 10000)))).toBe("c414·c482·4195");
});
