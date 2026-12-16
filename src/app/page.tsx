import { FirstScreen } from "@/components/first-screen";
import { readBook } from "@/lib/book-cache";
import { readSnapshot } from "@/lib/snapshot";

export default async function Home() {
  const [snapshot, book] = await Promise.all([readSnapshot(), readBook()]);
  return <FirstScreen s={snapshot} book={book} variant="section" />;
}
