import { day, hm, usd0 } from "@/lib/format";
import { costAt, costRange, floodCost, staleRuns, type SceneProps } from "./common";

type Geo = { w: number; h: number; left: number; histW: number; wallX: number; wallW: number; fs: number; phone: boolean };

const DESKTOP: Geo = { w: 640, h: 400, left: 16, histW: 392, wallX: 500, wallW: 46, fs: 13, phone: false };
const PHONE: Geo = { w: 340, h: 360, left: 4, histW: 172, wallX: 232, wallW: 30, fs: 13, phone: true };

/** Four or five round dollar ticks across the range, whatever the invoice amount: a step of
 *  1, 2 or 5 times a power of ten. */
function ticks(lo: number, hi: number): number[] {
  const raw = (hi - lo) / 5;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * pow).find((st) => st >= raw) ?? 10 * pow;
  const out: number[] = [];
  for (let c = Math.ceil(lo / step) * step; c < hi; c += step) out.push(c);
  return out;
}

/** Width of a label in the scene's font, estimated from its length (Bricolage averages about 0.52 em). */
const textW = (s: string, fs: number) => s.length * fs * 0.52;

/** Places each stale run's label: the long form when the run is wide enough, else the short one;
 *  centred on the run but kept between the history's left edge and "now"; dropped if it would
 *  overlap the label before it. */
function staleLabels(runs: [number, number][], X: (t: number) => number, pts: { t: number }[], g: Geo) {
  const long = "testnet feed paused for over an hour";
  const right = X(pts[pts.length - 1].t) - 6;
  let lastEnd = -Infinity;
  return runs.map(([a, b]) => {
    const x0 = X(pts[a].t);
    const x1 = X(pts[b].t);
    const w = x1 - x0;
    const label = w <= 40 ? null : !g.phone && w >= textW(long, g.fs) * 0.8 ? long : "paused";
    if (!label) return { a, b, label: null, cx: 0 };
    const half = textW(label, g.fs) / 2;
    const cx = Math.max(g.left + half, Math.min((x0 + x1) / 2, right - half));
    if (cx - half < lastEnd + 8) return { a, b, label: null, cx: 0 };
    lastEnd = cx + half;
    return { a, b, label, cx };
  });
}

/** A: the river in section. Invoice cost is the water; the wall stands at the fixing date with
 *  its crest at the ceiling; the band above the crest is what the vault pays; water spills over. */
function Drawing({ data: d, index, g }: SceneProps & { g: Geo }) {
  const pts = d.history;
  const t0 = pts[0].t;
  const t1 = pts[pts.length - 1].t;
  const { lo, hi } = costRange(d);
  const Y = (c: number) => g.h - 54 - ((c - lo) / (hi - lo)) * (g.h - 84);
  const X = (t: number) => g.left + ((t - t0) / (t1 - t0)) * g.histW;
  const crestY = Y(d.maxCost);
  const floodY = Y(floodCost(d));
  const base = Y(lo) + 8;
  const nowY = Y(costAt(d, pts[pts.length - 1].price));
  const line = pts.map((p, i) => `${i ? "L" : "M"}${X(p.t).toFixed(1)} ${Y(costAt(d, p.price)).toFixed(1)}`).join("");
  const sel = pts[index];
  const k = g.phone ? 0.55 : 1;
  const wx = g.wallX;
  const ww = g.wallW;
  const id = g.phone ? "p" : "d";

  return (
    <svg viewBox={`0 0 ${g.w} ${g.h}`} className="block h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id={`water-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-water)" stopOpacity="0.6" />
          <stop offset="1" stopColor="var(--color-water)" stopOpacity="0.08" />
        </linearGradient>
        <pattern id={`hatch-${id}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="var(--color-mist)" strokeWidth="1.6" />
        </pattern>
        <pattern id={`spill-${id}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
          <line x1="0" y1="0" x2="0" y2="6" stroke="var(--color-crest)" strokeWidth="1.1" />
        </pattern>
      </defs>
      {/* dollar scale, drawn faintly behind the history (from variant C) */}
      {ticks(lo, hi)
        .filter((c) => Y(c) > floodY + 14 && Math.abs(Y(c) - crestY) > 14 && Math.abs(Y(c) - 4 - (nowY - 10)) > 16)
        .map((c) => (
          <g key={c}>
            <line x1={g.left} x2={wx - 6} y1={Y(c)} y2={Y(c)} stroke="var(--color-rule)" strokeWidth="1" />
            <text x={wx - 10} y={Y(c) - 4} textAnchor="end" fontSize={g.fs - 1} fill="var(--color-dim)" className="font-head">
              ${(c / 1000).toFixed(1)}k
            </text>
          </g>
        ))}
      {/* the band the vault pays, and where protection ends */}
      <rect x="0" y={floodY} width={g.w} height={crestY - floodY} fill={`url(#spill-${id})`} opacity="0.16" />
      <line x1="0" x2={g.w} y1={floodY} y2={floodY} stroke="var(--color-spill)" strokeDasharray="2 5" strokeWidth="1.4" />
      <text x={g.left} y={floodY - 8} fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        {g.phone ? `protection ends ${d.ceiling.toFixed(4)}` : `above EUR/USD ${d.ceiling.toFixed(4)}, protection ends`}
      </text>
      <line x1="0" x2={wx} y1={crestY} y2={crestY} stroke="var(--color-crest)" strokeDasharray="4 4" opacity="0.5" />
      <text x={g.left} y={crestY - 10} fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        {g.phone ? `vault pays, up to ${usd0(d.maxPayout)}` : `the vault pays this band, up to ${usd0(d.maxPayout)}`}
      </text>
      {/* stale stretches; labels stay inside the history and never overlap each other */}
      {staleLabels(staleRuns(pts), X, pts, g).map(({ a, b, label, cx }) => (
        <g key={a}>
          <rect x={X(pts[a].t)} y={Y(hi)} width={Math.max(2, X(pts[b].t) - X(pts[a].t))} height={Y(lo) - Y(hi)} fill={`url(#hatch-${id})`} opacity="0.18" />
          {label && (
            <text x={cx} y={Y(costAt(d, pts[a].price)) - 10} textAnchor="middle" fontSize={g.fs} fill="var(--color-mist)" className="font-head">
              {label}
            </text>
          )}
        </g>
      ))}
      {/* the water */}
      <path d={`M${X(t0)} ${Y(lo)}${line.replace(/^M/, "L")}L${X(t1)} ${Y(lo)}Z`} fill={`url(#water-${id})`} />
      <path d={line} fill="none" stroke="var(--color-foam)" strokeWidth="2.2" strokeLinejoin="round" />
      {/* the unknown stretch to the fixing */}
      <line x1={X(t1)} x2={wx} y1={nowY} y2={nowY} stroke="var(--color-dim)" strokeDasharray="1 6" strokeWidth="2" strokeLinecap="round" />
      <text x={(X(t1) + wx) / 2} y={nowY - 10} textAnchor="middle" fontSize={g.fs} fill="var(--color-dim)" className="font-head">
        {Math.round((d.expiry - d.spotAt) / 86400)} {g.phone ? "d" : "days"}
      </text>
      {/* the weir */}
      <path
        d={`M${wx} ${base}L${wx} ${crestY + 10}Q${wx} ${crestY} ${wx + 10} ${crestY}L${wx + ww - 14} ${crestY}Q${wx + ww} ${crestY} ${wx + ww + 6} ${crestY + 28}Q${wx + ww + 14} ${base - 30} ${wx + ww + 56 * k} ${base}Z`}
        fill="oklch(0.36 0.035 200)"
        stroke="oklch(0.45 0.035 200)"
      />
      <line x1={wx - 4} x2={wx + ww + 2} y1={crestY} y2={crestY} stroke="var(--color-crest)" strokeWidth="4" strokeLinecap="round" />
      {Array.from({ length: 12 }, (_, i) => crestY + 10 + i * ((base - crestY - 16) / 12)).map((y, i) => (
        <rect key={y} x={wx + 2} y={y - 1} width={i % 4 === 0 ? 12 : 7} height="2" fill="var(--color-board)" />
      ))}
      <path
        d={`M${wx + ww - 14} ${crestY - 1}Q${wx + ww + 30 * k} ${crestY - 4} ${wx + ww + 40 * k} ${crestY + 40}Q${wx + ww + 48 * k} ${base - 40} ${wx + ww + 90 * k} ${base - 6}L${wx + ww + 62 * k} ${base - 6}Q${wx + ww + 26 * k} ${base - 50} ${wx + ww + 20 * k} ${crestY + 40}Q${wx + ww + 14 * k} ${crestY + 10} ${wx + ww - 14} ${crestY + 6}Z`}
        fill="var(--color-crest)"
        opacity="0.55"
      />
      <text x={wx + ww / 2 + 2} y={crestY - 12} textAnchor="middle" fontSize={g.fs + 2} fontWeight="700" fill="var(--color-foam)" className="font-head">
        {usd0(d.maxCost)}
      </text>
      <text x={g.w - 4} y={base - 12} textAnchor="end" fontSize={g.fs} fill="var(--color-spill)" className="font-head">
        spill
      </text>
      {/* axis */}
      <text x={X(t0)} y={base + 22} fontSize={g.fs} fill="var(--color-dim)" className="font-head">
        {g.phone ? day(t0) : `${day(t0)} ${hm(t0)}`}
      </text>
      <text x={X(t1)} y={base + 22} textAnchor="middle" fontSize={g.fs} fill="var(--color-mist)" className="font-head">
        now
      </text>
      <text x={wx + ww / 2 + 2} y={base + 22} textAnchor="middle" fontSize={g.fs} fill="var(--color-mist)" className="font-head">
        {day(d.expiry).replace(/^\w+ /, "")}
      </text>
      {/* the selected record: a level line across the river (from variant B), and its point */}
      <line
        x1={g.left}
        x2={wx}
        y1={Y(costAt(d, sel.price))}
        y2={Y(costAt(d, sel.price))}
        stroke="var(--color-foam)"
        strokeDasharray="3 4"
        opacity="0.55"
        className="motion-safe:transition-all motion-safe:duration-150"
      />
      <g style={{ transform: `translateX(${X(sel.t)}px)` }} className="motion-safe:transition-transform motion-safe:duration-150">
        <line x1="0" x2="0" y1={Y(hi)} y2={Y(lo)} stroke="var(--color-foam)" opacity="0.35" />
        <circle cx="0" cy={Y(costAt(d, sel.price))} r="6" fill="var(--color-foam)" stroke="var(--color-river)" strokeWidth="2.5" />
      </g>
    </svg>
  );
}

export function SectionScene(props: SceneProps) {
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
