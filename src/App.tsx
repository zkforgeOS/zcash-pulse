import { useState } from "react";
import { age, barWidth, decimal, duration, integer, scaled, share, utcMinute, utcTime, zec } from "./lib/format";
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
import type { BlockchairData } from "./lib/parse";
import type { Snapshot } from "./lib/poller";
import { blockchair, ledger, useNow, usePolling, useSnapshot } from "./sources";
import { BLOCKCHAIR, Dated, EXPLORER, Provenance, Reading, SourceStatus, Zec } from "./ui";

const COOLDOWN_MS = 10_000;

interface Props {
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
        void blockchair.refresh();
      }}
    >
      {busy ? "Refreshing" : wait > 0 ? `Refresh in ${Math.min(wait, COOLDOWN_MS / 1000)} s` : "Refresh now"}
    </button>
  );
}

function Height({ bc, now }: Props) {
  const d = bc.data;
  return (
    <section className="cell" aria-labelledby="height-h">
      <h2 id="height-h">Block height</h2>
      <p className="big num" data-testid="height">
        <Reading snap={bc}>{d?.height != null ? integer(d.height) : null}</Reading>
      </p>
      <Provenance source={BLOCKCHAIR} snap={bc} now={now} />
      <dl className="facts">
        <div>
          <dt>Block mined</dt>
          <dd className="num">
            <Reading snap={bc}>{d?.latestBlockAt != null ? utcTime(d.latestBlockAt) : null}</Reading>
          </dd>
        </div>
        <div>
          <dt>Time since that block</dt>
          <dd className="num">
            <Reading snap={bc}>{d?.latestBlockAt != null ? age(d.latestBlockAt, now) : null}</Reading>
          </dd>
        </div>
      </dl>
    </section>
  );
}

function Interval({ bc, now }: Props) {
  const observed = bc.data ? observedInterval(bc.data.blocks24h) : null;
  const height = bc.data?.height ?? ledger.height;
  const active = activeUpgrade(ledger.upgrades, height);
  const spec = specFor(active);
  const spans = bc.data ? windowSpansTargetChange(ledger.upgrades, height, bc.data.blocks24h) : false;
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
            {spec ? (
              <>
                {spec.spacing} s, <a href={zipUrl(spec.spacingZip)}>ZIP {spec.spacingZip}</a>
              </>
            ) : (
              "Not known to this application"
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
      <Dated takenAt={ledger.takenAt} now={now} />
    </section>
  );
}

function Activity({ bc, now }: Props) {
  const d = bc.data;
  const change = d?.priceChange24h ?? null;
  const readings: { label: string; value: string | null; detail?: string | null }[] = [
    { label: "Difficulty", value: d?.difficulty != null ? integer(Math.round(d.difficulty)) : null },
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
      <div className="head">
        <h2 id="activity-h">Mining and activity</h2>
        <Provenance source={BLOCKCHAIR} snap={bc} now={now} />
      </div>
      <dl className="tiles">
        {readings.map((r) => (
          <div key={r.label}>
            <dt>{r.label}</dt>
            <dd className="num">
              <Reading snap={bc}>{r.value}</Reading>
              {r.value !== null && r.detail && <span className="detail">{r.detail}</span>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const KIND_LABEL: Record<PoolKind, string> = { shielded: "Shielded", transparent: "Transparent", lockbox: "Lockboxes", other: "Other" };

function Supply({ now }: { now: number }) {
  const { supplyZat, nsmZat, pools, takenAt } = ledger;
  const rows = describePools(pools);
  const kinds = (Object.keys(KIND_LABEL) as PoolKind[])
    .map((kind) => ({ kind, zat: totalOf(rows.filter((r) => r.kind === kind)) }))
    .filter((k) => k.zat > 0n);
  return (
    <section className="panel" aria-labelledby="supply-h">
      <div className="head">
        <h2 id="supply-h">Supply by pool</h2>
        <Dated takenAt={takenAt} now={now} />
      </div>
      <p className="mid" data-testid="supply">
        <Zec zat={supplyZat} /> <span className="unit">ZEC issued</span>
      </p>
      <div className="stack" aria-hidden="true">
        {kinds.map((k) => (
          <span key={k.kind} className={k.kind} style={{ width: `${barWidth(k.zat, supplyZat)}%` }} />
        ))}
      </div>
      <ul className="legend">
        {kinds.map((k) => (
          <li key={k.kind}>
            <span className={`swatch ${k.kind}`} aria-hidden="true" />
            {KIND_LABEL[k.kind]} <span className="num">{share(k.zat, supplyZat)}</span>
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
                  {r.kind === "shielded" ? "Shielded. " : ""}
                  {r.note}
                </span>
              </th>
              <td className="r">
                <Zec zat={r.zat} />
              </td>
              <td className="r num">
                {share(r.zat, supplyZat)}
                <span className="bar" aria-hidden="true">
                  <span className={r.kind} style={{ width: `${barWidth(r.zat, supplyZat)}%` }} />
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="note">
        {totalOf(rows) === supplyZat ? "The pool balances add up to the supply exactly." : "The pool balances do not add up to the supply reported by the source."}
        {nsmZat !== null && (
          <>
            {" "}
            A further <span className="num">{zec(nsmZat)}</span> ZEC sits in the Network Sustainability Mechanism balance and is not part of the supply, see{" "}
            <a href={zipUrl(237)}>ZIP 237</a>.
          </>
        )}
      </p>
    </section>
  );
}

function Upgrades({ bc, now }: Props) {
  const height = bc.data?.height ?? ledger.height;
  const active = activeUpgrade(ledger.upgrades, height);
  const next = nextUpgrade(ledger.upgrades, height);
  const spacing = specFor(active)?.spacing;
  return (
    <section className="panel" aria-labelledby="upgrades-h">
      <div className="head">
        <h2 id="upgrades-h">Network upgrades</h2>
        <Dated takenAt={ledger.takenAt} now={now} />
      </div>
      <dl className="pair">
        <div>
          <dt>Active</dt>
          <dd className="mid" data-testid="active">
            {active?.name ?? "Not known"}
          </dd>
          {active && (
            <dd className="sub">
              Since height <span className="num">{integer(active.height)}</span>
            </dd>
          )}
        </div>
        <div>
          <dt>Next</dt>
          <dd className="mid" data-testid="next">
            {next?.name ?? "None scheduled"}
          </dd>
          <dd className="sub">
            {next ? (
              <>
                At height <span className="num">{integer(next.height)}</span>, in <span className="num">{integer(next.height - height)}</span> blocks
                {spacing !== undefined && `, about ${duration((next.height - height) * spacing)} at the target interval`}
              </>
            ) : (
              "As of the snapshot. An upgrade announced later is not shown."
            )}
          </dd>
        </div>
      </dl>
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
            {ledger.upgrades.toReversed().map((u) => {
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
        <p className="note">Heights come from the explorer snapshot. Targets and ZIP numbers were read from the ZIPs and the Zebra source on 2026-12-22.</p>
      </details>
    </section>
  );
}

export function App() {
  usePolling();
  const now = useNow();
  const bc = useSnapshot(blockchair);
  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>Zcash Pulse</h1>
          <p>Mainnet statistics, live and from a dated snapshot</p>
        </div>
        <RefreshButton busy={bc.loading} now={now} />
      </header>
      <main>
        <ul className="sources" aria-label="Source status">
          <SourceStatus source={BLOCKCHAIR} href="https://blockchair.com/zcash" covers="Height, mining, mempool, price" snap={bc} now={now} />
          <li className="source">
            <a href="https://mainnet.zcashexplorer.app/">{EXPLORER}</a>
            <span className="covers">Supply, pools, upgrade list</span>
            <span className="state">Snapshot, not live</span>
            <span className="num next">{utcMinute(ledger.takenAt)}</span>
          </li>
        </ul>
        <div className="lead">
          <Height bc={bc} now={now} />
          <Interval bc={bc} now={now} />
        </div>
        <Activity bc={bc} now={now} />
        <Supply now={now} />
        <Upgrades bc={bc} now={now} />
      </main>
      <footer>
        <p>
          Data: <a href="https://blockchair.com/zcash">Blockchair</a> every 120 s while this tab is visible, and a snapshot of{" "}
          <a href="https://mainnet.zcashexplorer.app/">Zcash Explorer</a> taken {utcMinute(ledger.takenAt)}. Block targets:{" "}
          <a href="https://zips.z.cash/">Zcash Improvement Proposals</a>.
        </p>
        <p>
          Independent project, not affiliated with the Electric Coin Company or the Zcash Foundation. <a href="https://github.com/zkforgeOS/zcash-pulse">Source code</a>, MIT license.
        </p>
      </footer>
    </div>
  );
}
