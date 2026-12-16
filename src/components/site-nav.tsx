"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** The four places a visitor goes: buy, find what they bought, watch settlement, fund the vault. */
export const NAV = [
  { href: "/", label: "Buy cover" },
  { href: "/covers", label: "Your covers" },
  { href: "/ledger", label: "Ledger" },
  { href: "/vault", label: "Vault" },
] as const;

export function SiteNav() {
  const path = usePathname();
  const current = (href: string) => (href === "/" ? path === "/" : path === href || path.startsWith(`${href}/`));
  // A cover page belongs to "Your covers".
  const active = (href: string) => current(href) || (href === "/covers" && path.startsWith("/cover/"));
  return (
    <nav aria-label="Main" className="max-sm:-mx-1 max-sm:w-full">
      <ul className="flex items-center gap-x-1 max-sm:justify-between sm:gap-x-2">
        {NAV.map(({ href, label }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={active(href) ? "page" : undefined}
              className="relative flex min-h-11 items-center px-2 font-head text-small font-semibold text-mist no-underline transition-colors hover:text-foam aria-[current=page]:text-foam sm:px-3"
            >
              {label}
              <span
                aria-hidden="true"
                className={`absolute inset-x-2 bottom-1.5 h-[2px] rounded-full bg-crest transition-opacity sm:inset-x-3 ${active(href) ? "opacity-100" : "opacity-0"}`}
              />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
