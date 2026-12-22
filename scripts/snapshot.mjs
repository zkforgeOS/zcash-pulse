/* global AbortSignal, URL, fetch, process */
// Writes src/data/explorer.json: supply, pools and upgrades with the time they were read.
// Run with: node scripts/snapshot.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const source = "https://mainnet.zcashexplorer.app/api/v1/blockchain-info";
const response = await fetch(source, { signal: AbortSignal.timeout(20_000) });
if (!response.ok) throw new Error(`${source} answered with status ${response.status}`);
const { chain, build, blocks, difficulty, chainSupply, nsmValueBalance, valuePools, upgrades } = await response.json();
if (chain !== "main" || !Number.isSafeInteger(blocks) || !Array.isArray(valuePools)) throw new Error("unexpected response");

const snapshot = {
  source,
  takenAt: new Date().toISOString(),
  response: { chain, build, blocks, difficulty, chainSupply, nsmValueBalance, valuePools, upgrades },
};
mkdirSync(new URL("../src/data/", import.meta.url), { recursive: true });
writeFileSync(new URL("../src/data/explorer.json", import.meta.url), `${JSON.stringify(snapshot, null, 2)}\n`);
process.stdout.write(`Height ${blocks}, taken ${snapshot.takenAt}\n`);
