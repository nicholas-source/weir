import type { Snapshot } from "@/lib/snapshot";
import type { SceneData } from "./scene/common";
import { SignatureLive, type Variant } from "./signature-live";

export function sceneData(s: Snapshot): SceneData {
  return {
    history: s.history,
    notional: s.quote.notional,
    strike: s.series.strike,
    ceiling: s.series.ceiling,
    premium: s.quote.premium,
    maxPayout: s.quote.maxPayout,
    maxCost: s.quote.maxCost,
    expiry: s.series.expiry,
    spotAt: s.quote.spotAt,
  };
}

/** Server half: the snapshot is read before render, so the scene is in the first HTML. */
export function Signature({ snapshot, variant }: { snapshot: Snapshot; variant: Variant }) {
  return (
    <SignatureLive
      data={sceneData(snapshot)}
      variant={variant}
      oracle={snapshot.contracts.fiatOracle}
      readAt={snapshot.readAt}
      ledger={snapshot.ledger}
    />
  );
}
