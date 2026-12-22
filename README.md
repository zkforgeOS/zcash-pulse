# Zcash Pulse

A single page of live Zcash mainnet statistics. Every group of numbers names its source and its age, and one source failing does not hide the other.

## Features

- Block height, difficulty, hashrate, 24 hour transactions, mempool, median fee and price.
- Observed block interval over 24 hours beside the target that the active network upgrade specifies.
- Supply split across every value pool, in exact ZEC and as a share, with a check that the pools add up to the supply.
- Active and next network upgrade, with the activation history and the ZIP that deployed each one.
- Manual refresh with a 10 second pause between requests. Automatic refresh every 60 seconds for the explorer and every 120 seconds for Blockchair, paused while the tab is hidden.
- Partial results: a failed source is named with the reason, and older values stay on screen with their real age.

No accounts, wallet connection, keys or tracking.

## Data sources

| Source | Used for |
| --- | --- |
| [Zcash Explorer](https://mainnet.zcashexplorer.app/api/v1/blockchain-info), `getblockchaininfo` from a Zebra node | Height, difficulty, supply, value pools, upgrades |
| [Blockchair](https://api.blockchair.com/zcash/stats) | 24 hour counts, hashrate, mempool, median fee, latest block time, price |
| [ZIP 208](https://zips.z.cash/zip-0208), [ZIP 218](https://zips.z.cash/zip-0218), the deployment ZIPs and [Zebra](https://github.com/ZcashFoundation/zebra/blob/main/zebra-chain/src/parameters/network_upgrade.rs), read on 2026-12-22 | Target block spacing and deployment ZIP per upgrade |

Blockchair's `circulation` field is negative for Zcash and is not used.

## How it works

- `src/lib/parse.ts` validates both responses. Unusable data is treated as an outage.
- `src/lib/network.ts` finds the active upgrade from activation heights and looks up its target by consensus branch id. An upgrade missing from the table is shown without a target. Nothing is assumed.
- `src/lib/format.ts` computes amounts and shares with `BigInt` zatoshi.
- `src/lib/poller.ts` polls each source on its own timer.

The observed interval is 86,400 seconds divided by Blockchair's 24 hour block count.

## Getting started

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
npm run build
```

The build in `dist/` is static and can be served from any host.

## Testing

```sh
npm test
npx playwright install chromium
npm run build && npm run e2e
```

Browser tests use responses recorded on 2026-12-22. One extra test opens the live sources and accepts an outage.

## Limitations

- The explorer answers status 403 to headless Chrome, observed on 2026-12-22. Automated screenshots and the live test therefore show its values as unavailable. Its response to an ordinary browser user agent allowed cross-origin reads. The full page was checked in a browser with a recorded explorer response, not with the live one.
- The explorer does not say when its data was assembled, so its age counts from when this page received it. The explorer allows caches to hold a response for 15 seconds.
- Blockchair's age uses its own timestamp and your device clock. A wrong clock gives a wrong age.
- The two sources can differ by several blocks because they are read at different moments.
- Blockchair does not state a hashrate unit in its response. Sol/s is inferred: it matches the reported difficulty at the current block interval.
- New upgrades need a new entry in `src/lib/network.ts` before their target is shown.
- There is no history, because neither endpoint provides it.

## Attribution

Network data by Zcash Explorer and Blockchair. Protocol facts from the Zcash Improvement Proposals (MIT) and Zebra by the Zcash Foundation. Built with React and Vite.

This is an independent project. It is not affiliated with the Electric Coin Company or the Zcash Foundation, and nothing here is financial advice.

## License

MIT, see [LICENSE](LICENSE).
