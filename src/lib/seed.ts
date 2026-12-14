// A deterministic fingerprint of a cover's terms, the same on the server and in the browser:
// the note number and the guilloché are drawn from it, so the same cover always prints the same.
function fnv1a(text: string, basis: bigint): bigint {
  let h = basis;
  for (const ch of new TextEncoder().encode(text)) {
    h ^= BigInt(ch);
    h = (h * BigInt("1099511628211")) & BigInt("0xffffffffffffffff");
  }
  return h;
}

/** 32 bytes of hex, from four FNV-1a passes with different bases. */
export function fingerprint(text: string): string {
  const bases = ["14695981039346656037", "1099511628211", "6364136223846793005", "1442695040888963407"];
  return bases.map((b) => fnv1a(text, BigInt(b)).toString(16).padStart(16, "0")).join("");
}

export function noteId(hex: string): string {
  return `${hex.slice(0, 4)}·${hex.slice(4, 8)}·${hex.slice(8, 12)}`;
}

/** The terms that identify a cover, in a fixed order. */
export function coverKey(vault: string, cover: number, series: number, strike: number, ceiling: number, expiry: number, notional: number) {
  return [vault, cover, series, strike, ceiling, expiry, notional].join("|");
}
