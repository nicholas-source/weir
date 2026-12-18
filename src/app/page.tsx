import { FirstScreen } from "@/components/first-screen";
import { readBook } from "@/lib/book-cache";
import { readSnapshot } from "@/lib/snapshot";

// The page renders whole from cached contract reads, so readers without JavaScript see the data;
// a navigation to it may wait for that render instead of showing a shared shell first.
export const instant = false;

export default async function Home() {
  const [snapshot, book] = await Promise.all([readSnapshot(), readBook()]);
  return <FirstScreen s={snapshot} book={book} variant="section" />;
}
