import { useState } from "react";
import { age, barWidth, decimal, duration, integer, scaled, share, utcTime, zec } from "./lib/format";
import {
  DAY_SECONDS,
  activeUpgrade,
  describePools,
  nextUpgrade,
  observedInterval,
  specFor,
  totalOf,
  windowSpansTargetChange,
  zipUrl,
  type PoolKind,
} from "./lib/network";
import type { BlockchairData, ExplorerData } from "./lib/parse";
import type { Snapshot } from "./lib/poller";
import { blockchair, explorer, useNow, usePolling, useSnapshot } from "./sources";
import { BLOCKCHAIR, EXPLORER, Provenance, Reading, SourceStatus, Zec } from "./ui";

const COOLDOWN_MS = 10_000;

interface Props {
  ex: Snapshot<ExplorerData>;
  bc: Snapshot<BlockchairData>;
  now: number;
}

function RefreshButton({ busy, now }: { busy: boolean; now: number }) {
  const [last, setLast] = useState<number | null>(null);
  const wait = last === null ? 0 : Math.ceil((last + COOLDOWN_MS - now) / 1000);
  const blocked = busy || wait > 0;
  return (
    <button
      type="button"
      className="refresh"
      aria-disabled={blocked}
      onClick={() => {
        if (blocked) return;
        setLast(Date.now());
        void explorer.refresh();
        void blockchair.refresh();
      }}
    >
      {busy ? "Refreshing" : wait > 0 ? `Refresh in ${Math.min(wait, COOLDOWN_MS / 1000)} s` : "Refresh now"}
    </button>
  );
}

function Height({ ex, bc, now }: Props) {
  const other = bc.data?.height ?? null;
  return (
    <section className="cell" aria-labelledby="height-h">
      <h2 id="height-h">Block height</h2>
      <p className="big num" data-testid="height">
        <Reading snap={ex}>{ex.data && integer(ex.data.height)}</Reading>
      </p>
      <Provenance source={EXPLORER} snap={ex} now={now} />
      <dl className="facts">
        <div>
          <dt>Height at Blockchair</dt>
          <dd className="num">
            <Reading snap={bc}>{other !== null ? integer(other) : null}</Reading>
          </dd>
        </div>
        <div>
          <dt>That block was mined</dt>
          <dd className="num">
            <Reading snap={bc}>{bc.data?.latestBlockAt != null ? `${utcTime(bc.data.latestBlockAt)}, ${age(bc.data.latestBlockAt, now)}` : null}</Reading>
          </dd>
        </div>
      </dl>
      <Provenance source={BLOCKCHAIR} snap={bc} now={now} />
    </section>
  );
}

function Interval({ ex, bc, now }: Props) {
  const observed = bc.data ? observedInterval(bc.data.blocks24h) : null;
  const active = ex.data ? activeUpgrade(ex.data.upgrades, ex.data.height) : null;
  const spec = specFor(active);
  const spans = ex.data && bc.data ? windowSpansTargetChange(ex.data.upgrades, ex.data.height, bc.data.blocks24h) : false;
  return (
    <section className="cell" aria-labelledby="interval-h">
      <h2 id="interval-h">Block interval, last 24 hours</h2>
      <p className="big num" data-testid="observed">
        <Reading snap={bc}>
          {observed !== null ? (
            <>
              {decimal(observed, 1)}
              <span className="unit"> s</span>
            </>
          ) : null}
        </Reading>
      </p>
      <Provenance source={BLOCKCHAIR} snap={bc} now={now} />
      <dl className="facts">
        <div>
          <dt>Target{active ? ` under ${active.name}` : ""}</dt>
          <dd className="num" data-testid="target">
            {active && !spec ? (
              "Not known to this application"
            ) : (
              <Reading snap={ex}>
                {spec ? (
                  <>
                    {spec.spacing} s, <a href={zipUrl(spec.spacingZip)}>ZIP {spec.spacingZip}</a>
                  </>
                ) : null}
              </Reading>
            )}
          </dd>
        </div>
        <div>
          <dt>Blocks counted</dt>
          <dd className="num">
            <Reading snap={bc}>{bc.data && `${integer(bc.data.blocks24h)}${spec && !spans ? `, ${integer(DAY_SECONDS / spec.spacing)} at target` : ""}`}</Reading>
          </dd>
        </div>
      </dl>
      {spans && <p className="note">The target changed within these 24 hours, so the average mixes two targets.</p>}
      <Provenance source={`Active upgrade: ${EXPLORER}`} snap={ex} now={now} />
    </section>
  );
}

function Activity({ ex, bc, now }: Props) {
  const d = bc.data;
  const change = d?.priceChange24h ?? null;
  const readings: { label: string; value: string | null; detail?: string | null }[] = [
    { label: "Hashrate, 24 h", value: d?.hashrate != null ? scaled(d.hashrate, "Sol/s") : null },
    { label: "Transactions, 24 h", value: d?.transactions24h != null ? integer(d.transactions24h) : null },
    {
      label: "Mempool",
      value: d?.mempoolTransactions != null ? `${integer(d.mempoolTransactions)} tx` : null,
      detail: d?.mempoolBytes != null ? scaled(d.mempoolBytes, "B", 1) : null,
    },
    { label: "Median fee, 24 h", value: d?.medianFeeZat != null ? `${zec(d.medianFeeZat)} ZEC` : null },
    {
      label: "Price",
      value: d?.priceUsd != null ? `$${decimal(d.priceUsd, 2)}` : null,
      detail: change !== null ? `${change > 0 ? "+" : ""}${decimal(change, 1)}% in 24 h` : null,
    },
  ];
  return (
    <section className="panel" aria-labelledby="activity-h">
      <h2 id="activity-h">Mining and activity</h2>
      <dl className="tiles">
        <div>
          <dt>Difficulty</dt>
          <dd className="num" data-testid="difficulty">
            <Reading snap={ex}>{ex.data?.difficulty != null ? integer(Math.round(ex.data.difficulty)) : null}</Reading>
          </dd>
          <dd>
            <Provenance source={EXPLORER} snap={ex} now={now} />
          </dd>
        </div>
        {readings.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd className="num">
              <Reading snap={bc}>{r.value}</Reading>
              {r.value !== null && r.detail && <span className="detail">{r.detail}</span>}
            </dd>
            <dd>
              <Provenance source={BLOCKCHAIR} snap={bc} now={now} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const KIND_LABEL: Record<PoolKind, string> = { shielded: "Shielded", transparent: "Transparent", lockbox: "Lockboxes", other: "Other" };

function Supply({ ex, now }: Props) {
  const data = ex.data;
  const rows = data ? describePools(data.pools) : [];
  const kinds = (Object.keys(KIND_LABEL) as PoolKind[])
    .map((kind) => ({ kind, zat: totalOf(rows.filter((r) => r.kind === kind)) }))
    .filter((k) => k.zat > 0n);
  const matches = data !== null && totalOf(rows) === data.supplyZat;
  return (
    <section className="panel" aria-labelledby="supply-h">
      <div className="head">
        <h2 id="supply-h">Supply by pool</h2>
        <Provenance source={EXPLORER} snap={ex} now={now} />
      </div>
      <p className="mid" data-testid="supply">
        <Reading snap={ex}>
          {data && (
            <>
              <Zec zat={data.supplyZat} /> <span className="unit">ZEC issued</span>
            </>
          )}
        </Reading>
      </p>
      {data && (
        <>
          <div className="stack" aria-hidden="true">
            {kinds.map((k) => (
              <span key={k.kind} className={k.kind} style={{ width: `${barWidth(k.zat, data.supplyZat)}%` }} />
            ))}
          </div>
          <ul className="legend">
            {kinds.map((k) => (
              <li key={k.kind}>
                <span className={`swatch ${k.kind}`} aria-hidden="true" />
                {KIND_LABEL[k.kind]} <span className="num">{share(k.zat, data.supplyZat)}</span>
              </li>
            ))}
          </ul>
          <table className="pools">
            <thead>
              <tr>
                <th scope="col">Pool</th>
                <th scope="col" className="r">
                  Balance, ZEC
                </th>
                <th scope="col" className="r">
                  Share of supply
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} data-pool={r.id}>
                  <th scope="row">
                    {r.name}
                    <span className="sub">
                      {KIND_LABEL[r.kind] === r.name || r.kind === "lockbox" ? "" : `${KIND_LABEL[r.kind]}. `}
                      {r.note}
                    </span>
                  </th>
                  <td className="r">
                    <Zec zat={r.zat} />
                  </td>
                  <td className="r num">
                    {share(r.zat, data.supplyZat)}
                    <span className="bar" aria-hidden="true">
                      <span className={r.kind} style={{ width: `${barWidth(r.zat, data.supplyZat)}%` }} />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">
            {matches ? "The pool balances add up to the supply exactly." : "The pool balances do not add up to the supply reported by the source."}
            {data.nsmZat !== null && (
              <>
                {" "}
                A further <span className="num">{zec(data.nsmZat)}</span> ZEC sits in the Network Sustainability Mechanism balance and is not part of the supply, see{" "}
                <a href={zipUrl(237)}>ZIP 237</a>.
              </>
            )}
          </p>
        </>
      )}
    </section>
  );
}

function Upgrades({ ex, now }: Props) {
  const data = ex.data;
  const active = data ? activeUpgrade(data.upgrades, data.height) : null;
  const next = data ? nextUpgrade(data.upgrades, data.height) : null;
  const spacing = specFor(active)?.spacing;
  return (
    <section className="panel" aria-labelledby="upgrades-h">
      <div className="head">
        <h2 id="upgrades-h">Network upgrades</h2>
        <Provenance source={EXPLORER} snap={ex} now={now} />
      </div>
      <dl className="pair">
        <div>
          <dt>Active</dt>
          <dd className="mid" data-testid="active">
            <Reading snap={ex}>{active?.name ?? null}</Reading>
          </dd>
          {data && active && (
            <dd className="sub">
              Since height <span className="num">{integer(active.height)}</span>, <span className="num">{integer(data.height - active.height)}</span> blocks ago
            </dd>
          )}
        </div>
        <div>
          <dt>Next</dt>
          <dd className="mid" data-testid="next">
            <Reading snap={ex}>{data && (next?.name ?? "None scheduled")}</Reading>
          </dd>
          {data && (
            <dd className="sub">
              {next ? (
                <>
                  At height <span className="num">{integer(next.height)}</span>, in <span className="num">{integer(next.height - data.height)}</span> blocks
                  {spacing !== undefined && `, about ${duration((next.height - data.height) * spacing)} at the target interval`}
                </>
              ) : (
                "The node lists no upgrade above the current height"
              )}
            </dd>
          )}
        </div>
      </dl>
      {data && (
        <details>
          <summary>Activation history</summary>
          <table>
            <thead>
              <tr>
                <th scope="col">Upgrade</th>
                <th scope="col" className="r">
                  Height
                </th>
                <th scope="col" className="r">
                  Target
                </th>
                <th scope="col" className="r">
                  Deployed by
                </th>
              </tr>
            </thead>
            <tbody>
              {data.upgrades.toReversed().map((u) => {
                const spec = specFor(u);
                return (
                  <tr key={u.branchId}>
                    <th scope="row">{u.name}</th>
                    <td className="r num">{integer(u.height)}</td>
                    <td className="r num">{spec ? `${spec.spacing} s` : "Not known"}</td>
                    <td className="r num">{spec ? <a href={zipUrl(spec.deploymentZip)}>ZIP {spec.deploymentZip}</a> : "Not known"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="note">Heights come from the node. Targets and ZIP numbers were read from the ZIPs and the Zebra source on 2026-12-22.</p>
        </details>
      )}
    </section>
  );
}

export function App() {
  usePolling();
  const now = useNow();
  const ex = useSnapshot(explorer);
  const bc = useSnapshot(blockchair);
  const props = { ex, bc, now };
  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>Zcash Pulse</h1>
          <p>Mainnet statistics from two public sources</p>
        </div>
        <RefreshButton busy={ex.loading || bc.loading} now={now} />
      </header>
      <main>
        <ul className="sources" aria-label="Source status">
          <SourceStatus source={EXPLORER} href="https://mainnet.zcashexplorer.app/" covers="Height, supply, upgrades" snap={ex} now={now} />
          <SourceStatus source={BLOCKCHAIR} href="https://blockchair.com/zcash" covers="24 hour counts, mempool, price" snap={bc} now={now} />
        </ul>
        <div className="lead">
          <Height {...props} />
          <Interval {...props} />
        </div>
        <Activity {...props} />
        <Supply {...props} />
        <Upgrades {...props} />
      </main>
      <footer>
        <p>
          Data: <a href="https://mainnet.zcashexplorer.app/">Zcash Explorer</a> every 60 s and <a href="https://blockchair.com/zcash">Blockchair</a> every 120 s while this tab is
          visible. Block targets: <a href="https://zips.z.cash/">Zcash Improvement Proposals</a>.
        </p>
        <p>
          Independent project, not affiliated with the Electric Coin Company or the Zcash Foundation. <a href="https://github.com/zkforgeOS/zcash-pulse">Source code</a>, MIT license.
        </p>
      </footer>
    </div>
  );
}
