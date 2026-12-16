// The book as the server renders it: read once a minute, so every page arrives complete in the
// first HTML and a settlement shows up within a minute without anyone reloading the chain.
import { cacheLife } from "next/cache";
import { loadBook, type Book } from "./book";

export async function readBook(): Promise<Book> {
  "use cache";
  cacheLife({ stale: 30, revalidate: 60, expire: 3600 });
  return loadBook();
}
