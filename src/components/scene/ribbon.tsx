import { day, usd0 } from "@/lib/format";
import { staleRuns, type SceneProps } from "./common";

type Geo = { w: number; h: number; left: number; right: number; fs: number; phone: boolean };
const DESKTOP: Geo = { w: 640, h: 360, left: 12, right: 92, fs: 13, phone: false };
const PHONE: Geo = { w: 340, h: 340, left: 4, right: 64, fs: 13, phone: true };

/** C: the rate as a river running toward the fixing date, with the protected band as a flood
 *  corridor. Rates on the line, the invoice's dollar cost on the right-hand scale. */
function Drawing({ data: d, index, g }: SceneProps & { g: Geo }) {
  const pts = d.history;
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const rates = pts.map((p) => p.price);
  const lo = Math.min(...rates) - (d.ceiling - d.strike) * 0.5;
  const hi = d.ceiling + (d.ceiling - d.strike) * 0.45;
  const top = 18;
  const bot = g.h - 40;
  const Y = (r: number) => bot - ((r - lo) / (hi - lo)) * (bot - top);
  // History takes the first 58% of the width, the run-up to the fixing the rest.
  const histEnd = g.left + (g.w - g.left - g.right) * 0.58;
  const X = (t: number) => g.left + ((t - t0) / (t1 - t0)) * (histEnd - g.left);
  const fixX = g.w - g.right;
  const id = g.phone ? "rp" : "rd";
  const sel = pts[index];
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)} ${Y(p.price).toFixed(1)}`).join("");
  const last = pts[pts.length - 1];

  return (
    <svg viewBox={`0 0 ${g.w} ${g.h}`} className="block h-auto w-full" aria-hidden="true">
      <defs>
        <pattern id={`hatch-${id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--color-mist)" strokeWidth="1.6" />
        </pattern>
        <linearGradient id={`band-${id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--color-crest)" stopOpacity="0.05" />
          <stop offset="1" stopColor="var(--color-crest)" stopOpacity="0.28" />
        </linearGradient>
      </defs>
      {/* the protected corridor */}
      <rect x={g.left} y={Y(d.ceiling)} width={fixX - g.left} height={Y(d.strike) - Y(d.ceiling)} fill={`url(#band-${id})`} />
      <line x1={g.left} x2={fixX} y1={Y(d.strike)} y2={Y(d.strike)} stroke="var(--color-crest)" strokeWidth="2.5" />
      <line x1={g.left} x2={fixX} y1={Y(d.ceiling)} y2={Y(d.ceiling)} stroke="var(--color-spill)" strokeDasharray="2 5" strokeWidth="1.4" />
      <text x={g.left + 4} y={Y(d.strike) - 8} fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        {g.phone ? "vault pays above here" : `above ${d.strike.toFixed(4)}, the vault pays the difference`}
      </text>
      <text x={g.left + 4} y={Y(d.ceiling) - 8} fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        {g.phone ? "protection ends" : `protection ends at ${d.ceiling.toFixed(4)}`}
      </text>
      {/* right-hand dollar scale */}
      {[d.strike, d.ceiling].map((r) => (
        <text key={r} x={g.w - 4} y={Y(r) + 4} textAnchor="end" fontSize={g.fs} fontWeight="700" fill="var(--color-foam)" className="font-head">
          {usd0(r * d.notional)}
        </text>
      ))}
      {/* stale stretches and the rate */}
      {staleRuns(pts).map(([a, b]) => (
        <rect key={a} x={X(pts[a].t)} y={top} width={Math.max(2, X(pts[b].t) - X(pts[a].t))} height={bot - top} fill={`url(#hatch-${id})`} opacity="0.18" />
      ))}
      <path d={`${line}L${X(t1)} ${bot}L${X(t0)} ${bot}Z`} fill="var(--color-water)" opacity="0.18" />
      <path d={line} fill="none" stroke="var(--color-foam)" strokeWidth="2.2" strokeLinejoin="round" />
      <line x1={X(t1)} x2={fixX} y1={Y(last.price)} y2={Y(last.price)} stroke="var(--color-dim)" strokeDasharray="1 6" strokeWidth="2" strokeLinecap="round" />
      {/* the fixing */}
      <line x1={fixX} x2={fixX} y1={top} y2={bot} stroke="var(--color-mist)" strokeWidth="1.5" />
      <text x={fixX} y={bot + 22} textAnchor="middle" fontSize={g.fs} fill="var(--color-mist)" className="font-head">
        fixing {day(d.expiry).replace(/^\w+ /, "")}
      </text>
      <text x={X(t0)} y={bot + 22} fontSize={g.fs} fill="var(--color-dim)" className="font-head">
        {day(t0)}
      </text>
      <text x={X(t1)} y={bot + 22} textAnchor="middle" fontSize={g.fs} fill="var(--color-mist)" className="font-head">
        now
      </text>
      <circle cx={X(sel.t)} cy={Y(sel.price)} r="6" fill="var(--color-foam)" stroke="var(--color-river)" strokeWidth="2.5" />
    </svg>
  );
}

export function RibbonScene(props: SceneProps) {
  return (
    <>
      <div className="hidden sm:block">
        <Drawing {...props} g={DESKTOP} />
      </div>
      <div className="sm:hidden">
        <Drawing {...props} g={PHONE} />
      </div>
    </>
  );
}
