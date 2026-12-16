import { notFound } from "next/navigation";
import { Suspense } from "react";
import { FirstScreen } from "@/components/first-screen";
import { readBook } from "@/lib/book-cache";
import type { Variant } from "@/components/signature-live";
import { readSnapshot } from "@/lib/snapshot";

// Development only: the first screen once per signature variant, for side-by-side screenshots.
const VARIANTS: Variant[] = ["section", "staff", "ribbon"];

export function generateStaticParams() {
  return VARIANTS.map((variant) => ({ variant }));
}

async function LabScreen({ params }: { params: Promise<{ variant: string }> }) {
  const { variant } = await params;
  if (process.env.NODE_ENV === "production" || !VARIANTS.includes(variant as Variant)) notFound();
  return <FirstScreen s={await readSnapshot()} book={await readBook()} variant={variant as Variant} />;
}

export default function Lab({ params }: { params: Promise<{ variant: string }> }) {
  return (
    <Suspense fallback={null}>
      <LabScreen params={params} />
    </Suspense>
  );
}
