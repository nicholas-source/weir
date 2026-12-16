import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, IBM_Plex_Mono, Newsreader } from "next/font/google";
import { WalletProvider } from "@/components/wallet-context";
import site from "@/lib/site.json";
import "./globals.css";

// Bricolage for the number, headings and labels; Newsreader for reading text and the cover note;
// a monospace only for addresses and hashes (D-009).
const head = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-bricolage",
  display: "swap",
});
const read = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});
const code = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-plex-mono", display: "swap" });

// Absolute URLs for the link-preview image: production, each Vercel preview, and locally.
const host =
  process.env.VERCEL_ENV === "production" ? process.env.VERCEL_PROJECT_PRODUCTION_URL : process.env.VERCEL_URL;
const origin = host ? `https://${host}` : `http://localhost:${process.env.PORT ?? 3000}`;

export const metadata: Metadata = {
  metadataBase: new URL(origin),
  title: `${site.name} · ${site.thesis}`,
  description: site.lede,
  openGraph: { title: site.name, description: site.thesis, type: "website" },
  twitter: { card: "summary_large_image", title: site.name, description: site.thesis },
};

export const viewport: Viewport = { themeColor: site.themeColor };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${head.variable} ${read.variable} ${code.variable}`}>
      <body className="antialiased">
        {/* One wallet connection across every page: buying, settling and funding share it. */}
        <WalletProvider>{children}</WalletProvider>
      </body>
    </html>
  );
}
