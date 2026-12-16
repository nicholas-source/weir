/** The four places a visitor goes: buy, find what they bought, watch settlement, fund the vault. */
export const NAV = [
  { href: "/", label: "Buy cover" },
  { href: "/covers", label: "Your covers" },
  { href: "/ledger", label: "Ledger" },
  { href: "/vault", label: "Vault" },
] as const;
