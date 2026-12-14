import type { Point } from "@/lib/snapshot";

export type SceneData = {
  history: Point[];
  notional: number;
  strike: number;
  ceiling: number;
  premium: number;
  maxPayout: number;
  maxCost: number;
  expiry: number;
  spotAt: number;
};

export type SceneProps = { data: SceneData; index: number };

/** What the invoice costs at a rate, before cover. */
export const costAt = (d: SceneData, rate: number) => d.notional * rate;

/** The cost level where protection ends: the ceiling rate, plus the premium already paid. */
export const floodCost = (d: SceneData) => d.notional * d.ceiling + d.premium;

/** A y-axis that keeps the water, the crest and the flood line in view, with room around them. */
export function costRange(d: SceneData) {
  const costs = d.history.map((p) => costAt(d, p.price));
  const lo = Math.min(...costs, d.maxCost) ;
  const hi = Math.max(...costs, floodCost(d));
  const pad = (hi - lo) * 0.12;
  return { lo: lo - pad, hi: hi + pad };
}

/** Indices where the stale flag changes, as [start, end] runs of stale points. */
export function staleRuns(points: Point[]): [number, number][] {
  const runs: [number, number][] = [];
  let start = -1;
  points.forEach((p, i) => {
    if (p.stale && start < 0) start = i;
    if ((!p.stale || i === points.length - 1) && start >= 0) {
      runs.push([start, p.stale ? i : i - 1]);
      start = -1;
    }
  });
  return runs;
}
