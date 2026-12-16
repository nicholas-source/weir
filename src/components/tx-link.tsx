import { NETWORK } from "@/lib/network";

/** A transaction, linked to the explorer by its first eight characters. */
export function TxLink({ hash, label }: { hash: string; label?: string }) {
  return (
    <a className="font-code text-[0.88em] underline decoration-rule underline-offset-4 hover:decoration-mist" href={`${NETWORK.explorer}/tx/${hash}`}>
      {label && <span className="font-read text-[1.14em]">{label} </span>}
      {hash.slice(0, 8)}…
    </a>
  );
}
