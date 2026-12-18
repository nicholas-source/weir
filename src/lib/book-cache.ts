// The book as the server renders it: read once a minute, so every page arrives complete in the
// first HTML and a settlement shows up within a minute without anyone reloading the chain.
import { cacheLife } from "next/cache";
import { loadBook, type Book } from "./book";
import { RETIRED } from "./network";

export async function readBook(): Promise<Book> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  return loadBook();
}

/** The retired vault's book, or null when no vault has been retired. It changes only when one of
 *  its remaining series is settled, so it is read less often. */
export async function readRetiredBook(): Promise<Book | null> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  return RETIRED ? loadBook({ vault: RETIRED.vault }) : null;
}
