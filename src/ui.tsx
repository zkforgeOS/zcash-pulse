import type { ReactNode } from "react";
import { age, splitZec, utcMinute } from "./lib/format";
import type { Snapshot } from "./lib/poller";

export const EXPLORER = "Zcash Explorer";
export const BLOCKCHAIR = "Blockchair";

type AnySnapshot = Snapshot<unknown>;

/** Names the source of a group of numbers and how old they are. */
export function Provenance({ source, snap, now }: { source: string; snap: AnySnapshot; now: number }) {
  return (
    <p className={snap.error ? "prov bad" : "prov"}>
      {source}, {snap.dataAt !== null ? <span className="num">{age(snap.dataAt, now)}</span> : snap.error ? "unavailable" : "loading"}
    </p>
  );
}

/** Provenance for the dated copy of the explorer data. */
export function Dated({ takenAt, now }: { takenAt: number; now: number }) {
  return (
    <p className="prov">
      {EXPLORER} snapshot, <span className="num">{utcMinute(takenAt)}</span>, <span className="num">{age(takenAt, now)}</span>
    </p>
  );
}

/** A value, or a plain word for why there is none. Never a stand-in number. */
export function Reading({ snap, children }: { snap: AnySnapshot; children: ReactNode }) {
  if (children !== null && children !== undefined) return <>{children}</>;
  return <span className="none">{snap.data === null && snap.error === null ? "Loading" : "Unavailable"}</span>;
}

export function Zec({ zat }: { zat: bigint }) {
  const [whole, fraction] = splitZec(zat);
  return (
    <span className="num">
      {whole}
      <span className="frac">.{fraction}</span>
    </span>
  );
}

function describe(source: string, snap: AnySnapshot): string {
  if (snap.error === null) return snap.data === null ? `Waiting for ${source}` : "Current";
  return snap.data === null ? `Unavailable: ${snap.error}` : `Showing older values: ${snap.error}`;
}

export function SourceStatus({ source, href, covers, snap, now }: { source: string; href: string; covers: string; snap: AnySnapshot; now: number }) {
  const next = snap.loading ? "Requesting" : snap.nextAt === null ? "Paused" : `Next in ${Math.max(0, Math.ceil((snap.nextAt - now) / 1000))} s`;
  return (
    <li className="source">
      <a href={href}>{source}</a>
      <span className="covers">{covers}</span>
      <span role="status" className={snap.error ? "state bad" : "state"}>
        {describe(source, snap)}
      </span>
      <span className="num next">{next}</span>
    </li>
  );
}
