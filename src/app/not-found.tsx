import Link from "next/link";
import { NAV } from "@/lib/nav";
import { Lockup } from "@/components/site-chrome";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-page px-4 py-16 sm:px-8 sm:py-24">
      <Lockup />
      <h1 className="mt-8 font-head text-h2 font-bold">There&rsquo;s nothing at this address.</h1>
      <p className="mt-3 max-w-[48ch] text-mist">
        A cover that hasn&rsquo;t been sold yet, or a link that was copied wrong. Everything Weir has sold is on the ledger.
      </p>
      <ul className="mt-6 flex flex-wrap gap-x-6 font-head font-semibold">
        {NAV.map(({ href, label }) => (
          <li key={href}>
            <Link href={href} className="inline-flex min-h-11 items-center text-foam underline underline-offset-4">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
