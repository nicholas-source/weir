"use client";

import { useState } from "react";

/** The premium limit for a terminal buy, in stroops: the live quote plus 2% headroom, since the
 *  vault re-prices when the buy executes. Never below the quote, never zero for a real quote. */
export const premiumLimit = (premium: number) => BigInt(Math.ceil(premium * 1.02 * 10_000_000));

/** Buying from a terminal with the Stellar CLI, for visitors without a browser wallet. The command
 *  is real: it buys on testnet with the account you name. */
export function BuyCommand({
  vault,
  series,
  notional,
  maxPremium,
}: {
  vault: string;
  series: number;
  notional: number;
  maxPremium: number;
}) {
  const [copied, setCopied] = useState(false);
  const units = BigInt(Math.round(notional)) * BigInt(10_000_000);
  const limit = premiumLimit(maxPremium);
  const command = [
    // One argument per line, so the command wraps only between arguments, never inside one.
    `stellar contract invoke --network testnet \\`,
    `  --source YOUR_ACCOUNT \\`,
    `  --id ${vault} \\`,
    `  -- buy --buyer YOUR_ACCOUNT \\`,
    `  --series ${series} --notional ${units} \\`,
    `  --max_premium ${limit}`,
  ].join("\n");

  return (
    <div className="mt-2 min-w-0 max-w-full rounded-xl border border-rule bg-[oklch(0.21_0.025_200)] p-4">
      <p className="font-head text-small text-mist">
        Needs the Stellar CLI and a testnet account holding USDC. The vault refuses the buy if the premium has risen past your
        limit or it cannot lock the full payout.
      </p>
      <pre tabIndex={0} aria-label="Buy command" className="mt-3 max-w-full overflow-x-auto font-code text-small leading-relaxed whitespace-pre text-foam">{command}</pre>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(command);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          } catch {
            setCopied(false);
          }
        }}
        className="mt-3 min-h-11 rounded-lg border border-rule px-4 font-head text-small font-semibold text-foam"
      >
        <span aria-live="polite">{copied ? "Copied" : "Copy command"}</span>
      </button>
    </div>
  );
}
