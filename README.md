# Zcash Pulse

[Open the application](https://zcash-pulse.apps.zkforge.fun) | [Development timeline](https://zkforge.fun/applications/zcash-pulse)

![Screenshot of Zcash Pulse](docs/screenshot.png)

A single page of Zcash mainnet statistics: live network numbers from Blockchair, and supply, pools and upgrades from a dated explorer snapshot. Every group of numbers names its source and its age.

## Features

- Live block height, difficulty, hashrate, 24 hour transactions, mempool, median fee and price.
- Observed block interval over 24 hours beside the target that the active network upgrade specifies.
- Supply split across every value pool, in exact ZEC and as a share, with a check that the pools add up to the supply. This part is a snapshot and shows its date.
- Active and next network upgrade, with the activation history and the ZIP that deployed each one.
- Manual refresh of the live numbers with a 10 second pause between requests. Automatic refresh every 120 seconds, paused while the tab is hidden.
- Partial results: when Blockchair fails the page says why, older values keep their real age, and the snapshot stays on screen.

No accounts, wallet connection, keys or tracking.

## Data sources

| Source | Used for |
| --- | --- |
| [Blockchair](https://api.blockchair.com/zcash/stats) | Live: height, latest block time, difficulty, 24 hour counts, hashrate, mempool, median fee, price |
| [Zcash Explorer](https://mainnet.zcashexplorer.app/api/v1/blockchain-info), `getblockchaininfo` from a Zebra node | Snapshot, not live: supply, value pools, upgrade list |
| [ZIP 208](https://zips.z.cash/zip-0208), [ZIP 218](https://zips.z.cash/zip-0218), the deployment ZIPs and [Zebra](https://github.com/ZcashFoundation/zebra/blob/main/zebra-chain/src/parameters/network_upgrade.rs), read on 2026-12-22 | Target block spacing and deployment ZIP per upgrade |

Blockchair's `circulation` field is negative for Zcash and is not used.

## How it works

- `scripts/snapshot.mjs` writes `src/data/explorer.json` with the time it was read.
- `src/lib/parse.ts` validates the live response and the snapshot. Unusable live data is treated as an outage.
- `src/lib/network.ts` finds the active upgrade from the live height and the activation heights in the snapshot, then looks up its target by consensus branch id. An upgrade missing from the table gets no target. Nothing is assumed.
- `src/lib/format.ts` computes amounts and shares with `BigInt` zatoshi.
- `src/lib/poller.ts` polls Blockchair.

The observed interval is 86,400 seconds divided by Blockchair's 24 hour block count.

## Getting started

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
npm run build
```

The build in `dist/` is static and can be served from any host. To update the snapshot, run `node scripts/snapshot.mjs` and build again.

## Testing

```sh
npm test
npx playwright install chromium
npm run build && npm run e2e
```

Browser tests use a Blockchair response recorded on 2026-12-22. One extra test opens the live source and accepts an outage.

## Limitations

- Supply, pools and upgrades are not live. The plan was to request them from the explorer every 60 seconds. The explorer answers status 403 to headless Chrome, so that path could not be verified in a browser or pass the release checks, and it was cut.
- The snapshot ages until someone runs the script and publishes a new build. An upgrade announced after its date is missing, and once it activates the active upgrade and the block target shown here would be wrong.
- Blockchair's age uses its own timestamp and your device clock. A wrong clock gives a wrong age.
- Blockchair does not state a hashrate unit in its response. Sol/s is inferred: it matches the reported difficulty at the current block interval.
- New upgrades also need an entry in `src/lib/network.ts` before their target is shown.
- There is no history, because neither endpoint provides it.

## Attribution

Network data by Blockchair and Zcash Explorer. Protocol facts from the Zcash Improvement Proposals (MIT) and Zebra by the Zcash Foundation. Built with React and Vite.

This is an independent project. It is not affiliated with the Electric Coin Company or the Zcash Foundation, and nothing here is financial advice.

## License

MIT, see [LICENSE](LICENSE).
