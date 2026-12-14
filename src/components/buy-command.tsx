"use client";

import { useState } from "react";

/** Until the wallet flow ships, the cover can be bought from a terminal with the Stellar CLI.
 *  The command is real: it quotes and buys on testnet with the account you name. */
export function BuyCommand({
  vault,
  series,
  notional,
  maxPremium,
  inline = false,
}: {
  vault: string;
  series: number;
  notional: number;
  maxPremium: number;
  inline?: boolean;
}) {
  const [open, setOpen] = useState(inline);
  const [copied, setCopied] = useState(false);
  const units = BigInt(Math.round(notional)) * BigInt(10_000_000);
  // A little headroom over the live quote, since the quote is re-read when the buy executes.
  const limit = BigInt(Math.ceil(maxPremium * 1.02 * 10_000_000));
  const command = [
    `stellar contract invoke --network testnet --source YOUR_ACCOUNT --id ${vault} -- \\`,
    `  buy --buyer YOUR_ACCOUNT --series ${series} --notional ${units} --max_premium ${limit}`,
  ].join("\n");

  return (
    <div className={inline ? "mt-2" : "mt-6"}>
      {!inline && (
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="buy-command"
          className="min-h-[52px] rounded-xl bg-crest px-6 font-head text-[1.08rem] font-bold text-[oklch(0.2_0.04_35)] transition-transform active:scale-[0.98] max-sm:w-full"
        >
          Lock this ceiling
        </button>
        <span className="font-head text-small text-mist">From your terminal for now; wallet checkout is next.</span>
      </div>
      )}
      {open && (
        <div id="buy-command" className="mt-3 rounded-xl border border-rule bg-[oklch(0.21_0.025_200)] p-4">
          <p className="font-head text-small text-mist">
            Needs the Stellar CLI and a testnet account holding USDC. The vault refuses the buy if the premium has risen past
            your limit or it cannot lock the full payout.
          </p>
          <pre className="mt-3 overflow-x-auto font-code text-small leading-relaxed text-foam">{command}</pre>
          <button
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(command);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
            className="mt-3 min-h-11 rounded-lg border border-rule px-4 font-head text-small font-semibold text-foam"
          >
            {copied ? "Copied" : "Copy command"}
          </button>
        </div>
      )}
    </div>
  );
}
