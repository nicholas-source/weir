"use client";

import { useState } from "react";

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
  // A little headroom over the live quote, since the quote is re-read when the buy executes.
  const limit = BigInt(Math.ceil(maxPremium * 1.02 * 10_000_000));
  const command = [
    `stellar contract invoke --network testnet --source YOUR_ACCOUNT --id ${vault} -- \\`,
    `  buy --buyer YOUR_ACCOUNT --series ${series} --notional ${units} --max_premium ${limit}`,
  ].join("\n");

  return (
    <div className="mt-2 rounded-xl border border-rule bg-[oklch(0.21_0.025_200)] p-4">
      <p className="font-head text-small text-mist">
        Needs the Stellar CLI and a testnet account holding USDC. The vault refuses the buy if the premium has risen past your
        limit or it cannot lock the full payout.
      </p>
      <pre className="mt-3 font-code text-small leading-relaxed break-all whitespace-pre-wrap text-foam">{command}</pre>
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
