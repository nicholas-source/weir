import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import site from "@/lib/site.json";
import { readSnapshot } from "@/lib/snapshot";

// The link preview on X, Discord and Telegram, and the gallery thumbnail: the same world as the
// page, with the headline figure read from testnet. If that read fails, the thesis stands alone;
// a preview never shows a number that wasn't read.
export const alt = `${site.name}: ${site.thesis}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const C = { river: "#0e2627", raised: "#133132", rule: "#27494b", foam: "#e2efea", mist: "#a6c1bd", water: "#319287", crest: "#ff8f52" };
const font = (f: string) => readFile(join(process.cwd(), "assets/fonts", f));

export default async function Image() {
  const [b800, b600, n400, n400i] = await Promise.all([
    font("bricolage-800.woff"),
    font("bricolage-600.woff"),
    font("newsreader-400.woff"),
    font("newsreader-400-italic.woff"),
  ]);
  const s = await readSnapshot().catch(() => null);
  const cost = s ? Math.round(s.quote.maxCost).toLocaleString("en-US") : null;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: C.river, padding: "56px 72px 0" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <svg width="58" height="41" viewBox="6 18.5 52 37">
            <path d="M8 31C14 29.5 20 32.5 26 31S31.5 29.5 34 31V54H8Z" fill={C.water} />
            <path d="M34 54V23H43C47.5 23 50 29 51.3 37.5C52.5 45 54.2 50.5 56 54Z" fill={C.foam} />
            <path d="M33 22.5H45.5" stroke={C.crest} strokeWidth="5" strokeLinecap="round" />
          </svg>
          <div style={{ fontFamily: "Bricolage", fontWeight: 800, fontSize: 54, color: C.foam, letterSpacing: -2 }}>weir</div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", marginTop: 34, fontFamily: "Newsreader", fontSize: 40, lineHeight: 1.3, color: C.mist, maxWidth: 900 }}>
          <div style={{ display: "flex", fontStyle: "italic", color: C.foam }}>FX protection for stablecoin invoices:</div>
          <div style={{ display: "flex" }}>fully funded the moment it&rsquo;s sold, paid at a price neither side can move.</div>
        </div>

        {cost && s ? (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 34 }}>
            <div style={{ display: "flex", fontFamily: "Bricolage", fontWeight: 600, fontSize: 30, color: C.foam }}>
              A €{s.quote.notional.toLocaleString("en-US")} invoice costs at most
            </div>
            <div style={{ display: "flex", alignItems: "flex-end", gap: 28 }}>
              <div style={{ display: "flex", fontFamily: "Bricolage", fontWeight: 800, fontSize: 132, lineHeight: 1, color: "#ffffff", letterSpacing: -4 }}>
                ${cost}
              </div>
              <div style={{ display: "flex", flexDirection: "column", fontFamily: "Bricolage", fontWeight: 600, fontSize: 26, color: C.mist, marginBottom: 14 }}>
                <div style={{ display: "flex" }}>if EUR/USD fixes at or below {s.series.ceiling.toFixed(4)}</div>
                <div style={{ display: "flex", color: C.water }}>live on Stellar testnet</div>
              </div>
            </div>
          </div>
        ) : null}

        <svg width="1056" height="44" viewBox="0 0 1056 44" style={{ marginTop: "auto", marginBottom: 28 }}>
          <path d="M0 8H196" stroke={C.water} strokeWidth="2" fill="none" />
          <path d="M196 8H214C230 8 236 24 244 34S260 42 284 42H1056" stroke={C.rule} strokeWidth="2" fill="none" />
          <path d="M192 8H220" stroke={C.crest} strokeWidth="5" strokeLinecap="round" />
        </svg>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Bricolage", data: b800, weight: 800, style: "normal" },
        { name: "Bricolage", data: b600, weight: 600, style: "normal" },
        { name: "Newsreader", data: n400, weight: 400, style: "normal" },
        { name: "Newsreader", data: n400i, weight: 400, style: "italic" },
      ],
    },
  );
}
