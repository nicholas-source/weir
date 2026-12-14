import { day, hm, usd0 } from "@/lib/format";
import { costAt, costRange, floodCost, staleRuns, type SceneProps } from "./common";

type Geo = { w: number; h: number; boardX: number; boardW: number; traceX: number; fs: number; phone: boolean };
const DESKTOP: Geo = { w: 640, h: 400, boardX: 24, boardW: 86, traceX: 170, fs: 13, phone: false };
const PHONE: Geo = { w: 340, h: 380, boardX: 4, boardW: 64, traceX: 108, fs: 13, phone: true };

/** B: a staff gauge at the weir's face. The water level is the invoice cost at the selected
 *  record; the crest is the ceiling; beside it, the day's records as a tide trace. */
function Drawing({ data: d, index, g }: SceneProps & { g: Geo }) {
  const pts = d.history;
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const { lo, hi } = costRange(d);
  const top = 24;
  const bot = g.h - 40;
  const Y = (c: number) => bot - ((c - lo) / (hi - lo)) * (bot - top);
  const X = (t: number) => g.traceX + ((t - t0) / (t1 - t0)) * (g.w - g.traceX - 12);
  const sel = pts[index];
  const level = Y(costAt(d, sel.price));
  const crestY = Y(d.maxCost);
  const floodY = Y(floodCost(d));
  const id = g.phone ? "sp" : "sd";
  const step = (hi - lo) / 10;
  const ticks = Array.from({ length: 41 }, (_, i) => lo + (i * step) / 4).filter((c) => c <= hi);
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)} ${Y(costAt(d, p.price)).toFixed(1)}`).join("");

  return (
    <svg viewBox={`0 0 ${g.w} ${g.h}`} className="block h-auto w-full" aria-hidden="true">
      <defs>
        <pattern id={`hatch-${id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--color-mist)" strokeWidth="1.6" />
        </pattern>
        <pattern id={`spill-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-crest)" strokeWidth="1.1" />
        </pattern>
      </defs>
      {/* the board */}
      <rect x={g.boardX} y={top} width={g.boardW} height={bot - top} rx="3" fill="var(--color-board)" />
      {ticks.map((c, i) => (
        <rect key={c} x={g.boardX} y={Y(c) - 1} width={i % 4 === 0 ? g.boardW * 0.55 : g.boardW * 0.28} height="2" fill="oklch(0.2 0.02 90)" />
      ))}
      {ticks
        .filter((_, i) => i % 8 === 0)
        .map((c) => (
          <text key={c} x={g.boardX + g.boardW - 4} y={Y(c) + 4} textAnchor="end" fontSize={g.fs - 1} fill="oklch(0.2 0.02 90)" className="font-head" fontWeight="600">
            {Math.round(c / 100) / 10}k
          </text>
        ))}
      {/* water at the selected record */}
      <rect x="0" y={level} width={g.w} height={bot - level + 40} fill="var(--color-water)" opacity="0.26" className="motion-safe:transition-all motion-safe:duration-200" />
      <line x1="0" x2={g.w} y1={level} y2={level} stroke="var(--color-foam)" strokeWidth="2" className="motion-safe:transition-all motion-safe:duration-200" />
      {/* crest, spill band, flood line */}
      <rect x={g.boardX + g.boardW} y={floodY} width={g.w} height={crestY - floodY} fill={`url(#spill-${id})`} opacity="0.18" />
      <line x1={g.boardX} x2={g.w} y1={crestY} y2={crestY} stroke="var(--color-crest)" strokeWidth="3" />
      <line x1={g.boardX} x2={g.w} y1={floodY} y2={floodY} stroke="var(--color-spill)" strokeDasharray="2 5" strokeWidth="1.4" />
      <text x={g.w - 6} y={crestY + 20} textAnchor="end" fontSize={g.fs + 1} fontWeight="700" fill="var(--color-foam)" className="font-head">
        crest {usd0(d.maxCost)}
      </text>
      <text x={g.w - 6} y={floodY - 8} textAnchor="end" fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        {g.phone ? `ends at ${d.ceiling.toFixed(4)}` : `above EUR/USD ${d.ceiling.toFixed(4)}, protection ends`}
      </text>
      <text x={g.w - 6} y={(crestY + floodY) / 2 + 4} textAnchor="end" fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        vault pays, up to {usd0(d.maxPayout)}
      </text>
      {/* the tide trace */}
      {staleRuns(pts).map(([a, b]) => (
        <rect key={a} x={X(pts[a].t)} y={top} width={Math.max(2, X(pts[b].t) - X(pts[a].t))} height={bot - top} fill={`url(#hatch-${id})`} opacity="0.18" />
      ))}
      <path d={line} fill="none" stroke="var(--color-mist)" strokeWidth="1.6" strokeLinejoin="round" opacity="0.9" />
      <circle cx={X(sel.t)} cy={level} r="5.5" fill="var(--color-foam)" stroke="var(--color-river)" strokeWidth="2.5" />
      <text x={g.traceX} y={bot + 22} fontSize={g.fs} fill="var(--color-dim)" className="font-head">
        {g.phone ? day(t0) : `${day(t0)} ${hm(t0)}`}
      </text>
      <text x={g.w - 12} y={bot + 22} textAnchor="end" fontSize={g.fs} fill="var(--color-mist)" className="font-head">
        now
      </text>
    </svg>
  );
}

export function StaffScene(props: SceneProps) {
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
