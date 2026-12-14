import { FirstScreen } from "@/components/first-screen";
import { readSnapshot } from "@/lib/snapshot";

export default async function Home() {
  const snapshot = await readSnapshot();
  return <FirstScreen s={snapshot} variant="section" />;
}
