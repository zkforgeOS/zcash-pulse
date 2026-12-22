import type { Pool, Upgrade } from "./parse";

export const DAY_SECONDS = 86_400;

interface UpgradeSpec {
  /** Block target spacing in seconds. */
  spacing: number;
  /** ZIP that sets the spacing. */
  spacingZip: number;
  /** ZIP that deploys the upgrade. */
  deploymentZip: number;
}

/**
 * Keyed by consensus branch id. Read on 2026-12-22 from ZIP 208, ZIP 218, the
 * deployment ZIPs and zebra-chain/src/parameters/network_upgrade.rs.
 * An upgrade that is missing here gets no target: it is never guessed.
 */
const SPECS: Readonly<Record<string, UpgradeSpec>> = {
  "5ba81b19": { spacing: 150, spacingZip: 208, deploymentZip: 201 },
  "76b809bb": { spacing: 150, spacingZip: 208, deploymentZip: 205 },
  "2bb40e60": { spacing: 75, spacingZip: 208, deploymentZip: 206 },
  f5b9230b: { spacing: 75, spacingZip: 208, deploymentZip: 250 },
  e9ff75a6: { spacing: 75, spacingZip: 208, deploymentZip: 251 },
  c2d6d0b4: { spacing: 75, spacingZip: 208, deploymentZip: 252 },
  c8e71055: { spacing: 75, spacingZip: 208, deploymentZip: 253 },
  "4dec4df0": { spacing: 75, spacingZip: 208, deploymentZip: 255 },
  "5437f330": { spacing: 75, spacingZip: 208, deploymentZip: 257 },
  "37a5165b": { spacing: 75, spacingZip: 208, deploymentZip: 258 },
  "77190ad9": { spacing: 25, spacingZip: 218, deploymentZip: 259 },
  "42e13092": { spacing: 25, spacingZip: 218, deploymentZip: 280 },
};

export function specFor(upgrade: Upgrade | null): UpgradeSpec | null {
  return upgrade && Object.hasOwn(SPECS, upgrade.branchId) ? (SPECS[upgrade.branchId] ?? null) : null;
}

export function zipUrl(zip: number): string {
  return `https://zips.z.cash/zip-${String(zip).padStart(4, "0")}`;
}

/** The upgrade whose rules apply at a height. Upgrades must be ascending. */
export function activeUpgrade(upgrades: Upgrade[], height: number): Upgrade | null {
  return upgrades.findLast((u) => u.height <= height) ?? null;
}

export function nextUpgrade(upgrades: Upgrade[], height: number): Upgrade | null {
  return upgrades.find((u) => u.height > height) ?? null;
}

/** Mean seconds between blocks over the last 24 hours. */
export function observedInterval(blocks24h: number): number | null {
  return blocks24h > 0 ? DAY_SECONDS / blocks24h : null;
}

/** True when the 24 hour window reaches back past a change of target spacing. */
export function windowSpansTargetChange(upgrades: Upgrade[], height: number, blocks24h: number): boolean {
  const now = specFor(activeUpgrade(upgrades, height));
  const then = specFor(activeUpgrade(upgrades, height - blocks24h));
  return now?.spacing !== then?.spacing;
}

export type PoolKind = "shielded" | "transparent" | "lockbox" | "other";

interface PoolInfo {
  name: string;
  kind: PoolKind;
  note: string;
}

const POOLS: Readonly<Record<string, PoolInfo>> = {
  ironwood: { name: "Ironwood", kind: "shielded", note: "Introduced by NU6.3" },
  orchard: { name: "Orchard", kind: "shielded", note: "Introduced by NU5" },
  sapling: { name: "Sapling", kind: "shielded", note: "Closed to new value since NU8" },
  sprout: { name: "Sprout", kind: "shielded", note: "Unspendable since NU7" },
  transparent: { name: "Transparent", kind: "transparent", note: "Publicly visible balances" },
  lockbox: { name: "Dev fund lockbox", kind: "lockbox", note: "Deferred development fund" },
  fdldf: { name: "FDLDF lockbox", kind: "lockbox", note: "Future development and legal defense" },
};

export interface PoolRow extends PoolInfo {
  id: string;
  zat: bigint;
}

const ORDER: PoolKind[] = ["shielded", "transparent", "lockbox", "other"];

/** Names each pool, then sorts by kind and balance. Unknown pools keep their raw id. */
export function describePools(pools: Pool[]): PoolRow[] {
  return pools
    .map((p): PoolRow => {
      const info = Object.hasOwn(POOLS, p.id) ? POOLS[p.id] : undefined;
      return { ...p, ...(info ?? { name: p.id, kind: "other", note: "Not known to this application" }) };
    })
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || (a.zat < b.zat ? 1 : a.zat > b.zat ? -1 : 0));
}

export function totalOf(rows: { zat: bigint }[]): bigint {
  return rows.reduce((sum, r) => sum + r.zat, 0n);
}
