/** Responses recorded on 2026-12-22, trimmed to the fields that are read. Used by tests only. */

const pool = (id: string, chainValueZat: number) => ({ id, chainValueZat, monitored: true });
const upgrade = (name: string, activationheight: number, status = "active") => ({ name, activationheight, status });

export const explorerFixture = {
  chain: "main",
  build: "v8.0.1+git.ffb7970",
  blocks: 3705070,
  difficulty: 122492671.46168308,
  chainSupply: { chainValueZat: 1711035067120096, monitored: true },
  nsmValueBalance: { id: "nsm", chainValueZat: 42068242682, monitored: true },
  upgrades: {
    "2bb40e60": upgrade("Blossom", 653600),
    "37a5165b": upgrade("NU6.3", 3428143),
    "42e13092": upgrade("NU8", 3685000),
    "4dec4df0": upgrade("NU6.1", 3146400),
    "5437f330": upgrade("NU6.2", 3364600),
    "5ba81b19": upgrade("Overwinter", 347500),
    "76b809bb": upgrade("Sapling", 419200),
    "77190ad9": upgrade("NU7", 3543405),
    c2d6d0b4: upgrade("NU5", 1687104),
    c8e71055: upgrade("NU6", 2726400),
    e9ff75a6: upgrade("Canopy", 1046400),
    f5b9230b: upgrade("Heartwood", 903000),
  } as Record<string, ReturnType<typeof upgrade>>,
  valuePools: [
    pool("transparent", 1210299356855131),
    pool("sprout", 1222421094946),
    pool("sapling", 24594162433132),
    pool("orchard", 23429300999579),
    pool("lockbox", 8454256088334),
    pool("ironwood", 442951940495688),
    pool("fdldf", 83629153286),
  ],
};

export const blockchairFixture = {
  data: {
    circulation: -338916594175049,
    blocks_24h: 3468,
    transactions_24h: 10129,
    mempool_transactions: 7,
    mempool_size: 41858,
    best_block_height: 3705052,
    difficulty: 119979761.36554226,
    best_block_time: "2026-12-22 22:40:02",
    median_transaction_fee_24h: 3000,
    hashrate_24h: "40375612800",
    market_price_usd: 811.32,
    market_price_usd_change_24h_percentage: 30.5902,
  },
  context: { code: 200, cache: { since: "2026-12-22 22:40:17", until: "2026-12-22 22:41:28" } },
};
