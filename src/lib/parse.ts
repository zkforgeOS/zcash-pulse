/** Boundary validation. Everything from the network is unknown until it passes here. */

export class DataError extends Error {}

export interface Pool {
  id: string;
  zat: bigint;
}

export interface Upgrade {
  branchId: string;
  name: string;
  height: number;
}

export interface ExplorerData {
  height: number;
  difficulty: number | null;
  supplyZat: bigint;
  pools: Pool[];
  /** Value removed from circulation under ZIP 237. Not part of the supply. */
  nsmZat: bigint | null;
  /** Ascending by activation height. */
  upgrades: Upgrade[];
  node: string | null;
}

export interface BlockchairData {
  blocks24h: number;
  height: number | null;
  difficulty: number | null;
  latestBlockAt: number | null;
  transactions24h: number | null;
  hashrate: number | null;
  mempoolTransactions: number | null;
  mempoolBytes: number | null;
  medianFeeZat: bigint | null;
  priceUsd: number | null;
  priceChange24h: number | null;
}

export interface Parsed<T> {
  data: T;
  /** When the source says it assembled the data, or null when it does not say. */
  assembledAt: number | null;
}

type Json = Record<string, unknown>;

function object(value: unknown, name: string): Json {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new DataError(`${name} is not an object`);
  return value as Json;
}

function count(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function requiredCount(value: unknown, name: string): number {
  const n = count(value);
  if (n === null) throw new DataError(`${name} is not a whole number`);
  return n;
}

function positive(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function label(value: unknown, name: string): string {
  if (typeof value !== "string" || !/^[\w .+-]{1,40}$/.test(value)) throw new DataError(`${name} is not a short label`);
  return value;
}

/** Blockchair writes UTC times as "2026-12-22 22:40:02". */
export function parseUtc(value: unknown): number | null {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(value)) return null;
  const ms = Date.parse(`${value.replace(" ", "T")}Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function parseExplorer(raw: unknown): Parsed<ExplorerData> {
  const root = object(raw, "response");
  if (root.chain !== "main") throw new DataError("the node is not on mainnet");
  const supply = object(root.chainSupply, "chainSupply");
  if (!Array.isArray(root.valuePools) || root.valuePools.length === 0) throw new DataError("valuePools is missing");

  const pools = root.valuePools.map((entry: unknown): Pool => {
    const pool = object(entry, "pool");
    if (pool.monitored === false) throw new DataError("the node does not track every pool");
    return { id: label(pool.id, "pool id"), zat: BigInt(requiredCount(pool.chainValueZat, "pool balance")) };
  });
  if (new Set(pools.map((p) => p.id)).size !== pools.length) throw new DataError("a pool is listed twice");

  const upgrades = Object.entries(object(root.upgrades, "upgrades")).map(([branchId, entry]): Upgrade => {
    const upgrade = object(entry, "upgrade");
    return {
      branchId: label(branchId, "branch id").toLowerCase(),
      name: label(upgrade.name, "upgrade name"),
      height: requiredCount(upgrade.activationheight, "activation height"),
    };
  });
  upgrades.sort((a, b) => a.height - b.height);

  const supplyZat = requiredCount(supply.chainValueZat, "supply");
  if (supplyZat === 0) throw new DataError("supply is zero");
  const nsm = typeof root.nsmValueBalance === "object" && root.nsmValueBalance !== null ? count((root.nsmValueBalance as Json).chainValueZat) : null;

  return {
    data: {
      height: requiredCount(root.blocks, "blocks"),
      difficulty: positive(root.difficulty),
      supplyZat: BigInt(supplyZat),
      pools,
      nsmZat: nsm === null ? null : BigInt(nsm),
      upgrades,
      node: typeof root.build === "string" && /^[\w.+-]{1,40}$/.test(root.build) ? root.build : null,
    },
    assembledAt: null,
  };
}

/** The "circulation" field is negative for Zcash and is deliberately not read. */
export function parseBlockchair(raw: unknown): Parsed<BlockchairData> {
  const root = object(raw, "response");
  const data = object(root.data, "data");
  const blocks24h = requiredCount(data.blocks_24h, "blocks_24h");
  const context = typeof root.context === "object" && root.context !== null ? (root.context as Json) : {};
  const cache = typeof context.cache === "object" && context.cache !== null ? (context.cache as Json) : {};
  const fee = count(data.median_transaction_fee_24h);
  const hashrate = typeof data.hashrate_24h === "string" && /^\d{1,30}$/.test(data.hashrate_24h) ? Number(data.hashrate_24h) : data.hashrate_24h;

  return {
    data: {
      blocks24h,
      height: count(data.best_block_height),
      difficulty: positive(data.difficulty),
      latestBlockAt: parseUtc(data.best_block_time),
      transactions24h: count(data.transactions_24h),
      hashrate: positive(hashrate),
      mempoolTransactions: count(data.mempool_transactions),
      mempoolBytes: count(data.mempool_size),
      medianFeeZat: fee === null ? null : BigInt(fee),
      priceUsd: positive(data.market_price_usd),
      priceChange24h: finite(data.market_price_usd_change_24h_percentage),
    },
    assembledAt: parseUtc(cache.since),
  };
}
