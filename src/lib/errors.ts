// The vault's contract errors (contracts/vault/src/lib.rs), in words a buyer can act on.
const MESSAGES: Record<number, string> = {
  1: "The amount must be greater than zero.",
  2: "That deposit is too small to mint a share.",
  3: "You hold fewer shares than that.",
  4: "The vault can't lock the full payout for that amount right now. Try a smaller invoice.",
  5: "That amount is too large.",
  6: "That withdrawal is too small to return anything.",
  7: "That series doesn't exist.",
  8: "Those series terms are inconsistent.",
  9: "This series has stopped selling cover: it's within five minutes of its fixing.",
  10: "The oracle's latest price is more than 15 minutes old, so the vault won't quote. Try again shortly.",
  11: "The premium rose past your limit since the quote. Review the new quote and try again.",
  12: "The oracle has no price for this pair right now.",
  13: "That cover doesn't exist.",
  14: "This series hasn't reached its fixing time yet.",
  15: "The fix window has closed; the series can only be voided.",
  16: "This series is already fixed or void.",
  17: "The oracle has no record for the fixing slot, so the vault refuses to fix.",
  18: "The oracle repeated the same value for over an hour, so the vault refuses to fix on it.",
  19: "The second price source has no record for the fixing slot, so the vault refuses to fix.",
  20: "The two price sources disagree by more than this series allows, so the vault refuses to fix.",
  21: "The fixing record passes every check, so this series must be fixed, not voided.",
  22: "This cover has already been paid or refunded.",
  23: "This series hasn't been fixed or voided yet.",
};

/** Finds `Error(Contract, #n)` in a simulation or result message and explains it. */
export function explain(message: string): string {
  const m = message.match(/Error\(Contract, #(\d+)\)/);
  if (m && MESSAGES[Number(m[1])]) return MESSAGES[Number(m[1])];
  if (/rejected|declined|denied|cancel/i.test(message)) return "The wallet didn't sign. Nothing was sent.";
  if (/insufficient|underfunded|balance/i.test(message)) return "Your account doesn't hold enough for this. Get test USDC first.";
  return message.length > 220 ? `${message.slice(0, 220)}…` : message;
}

/** Why a series was voided, from the reason code in its void event, said as what happened. */
const VOID_REASONS: Record<number, string> = {
  15: "nobody fixed it within 12 hours of its expiry",
  17: "the oracle had no record for the fixing slot",
  18: "the oracle repeated one value for over an hour",
  19: "the second price source had no record for the fixing slot",
  20: "the two price sources disagreed by more than the series allows",
};

export const voidReason = (code: number) => VOID_REASONS[code] ?? `the vault refused the fixing (contract error #${code})`;
