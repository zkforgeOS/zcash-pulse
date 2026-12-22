import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blockchairFixture, explorerFixture } from "./fixtures";
import { age, scaled, share, splitZec, zec } from "./format";
import { activeUpgrade, describePools, nextUpgrade, observedInterval, specFor, totalOf, windowSpansTargetChange } from "./network";
import { DataError, parseBlockchair, parseExplorer, parseUtc } from "./parse";
import { Poller } from "./poller";

const explorer = () => parseExplorer(structuredClone(explorerFixture)).data;

describe("block interval", () => {
  it("[A1] derives the interval from the 24 hour block count", () => {
    expect(observedInterval(3456)).toBe(25);
    expect(observedInterval(3468)).toBeCloseTo(24.913, 3);
    expect(observedInterval(0)).toBeNull();
  });

  it("[A1] looks the target up per upgrade and never guesses one", () => {
    const { upgrades } = explorer();
    expect(specFor(activeUpgrade(upgrades, 3705070))?.spacing).toBe(25);
    expect(specFor(activeUpgrade(upgrades, 3543404))?.spacing).toBe(75);
    expect(specFor(activeUpgrade(upgrades, 653599))?.spacing).toBe(150);
    expect(specFor({ branchId: "deadbeef", name: "NU9", height: 1 })).toBeNull();
    expect(specFor({ branchId: "constructor", name: "NU9", height: 1 })).toBeNull();
  });

  it("[A1] notices a 24 hour window that reaches past a change of target", () => {
    const { upgrades } = explorer();
    expect(windowSpansTargetChange(upgrades, 3543500, 1200)).toBe(true);
    expect(windowSpansTargetChange(upgrades, 3685100, 3468)).toBe(false);
  });
});

describe("supply", () => {
  it("[A2] keeps pool balances exact and adding up to the supply", () => {
    const data = explorer();
    expect(totalOf(data.pools)).toBe(data.supplyZat);
    expect(splitZec(data.supplyZat)).toEqual(["17,110,350", "67120096"]);
    expect(zec(3000n)).toBe("0.00003");
  });

  it("[A2] rounds shares half up in integer arithmetic", () => {
    expect(share(442951940495688n, 1711035067120096n)).toBe("25.89%");
    expect(share(83629153286n, 1711035067120096n)).toBe("<0.01%");
    expect(share(1n, 20000n)).toBe("0.01%");
    expect(share(0n, 5n)).toBe("0.00%");
  });

  it("[A2] does not carry the Blockchair circulation field", () => {
    expect(JSON.stringify(parseBlockchair(blockchairFixture).data, (_, v: unknown) => (typeof v === "bigint" ? v.toString() : v))).not.toContain("338916594175049");
  });

  it("sorts shielded pools first and keeps unknown pools visible", () => {
    const rows = describePools([...explorer().pools, { id: "newpool", zat: 5n }]);
    expect(rows.map((r) => r.id)).toEqual(["ironwood", "sapling", "orchard", "sprout", "transparent", "lockbox", "fdldf", "newpool"]);
    expect(rows.at(-1)?.kind).toBe("other");
  });
});

describe("upgrades", () => {
  it("[A3] switches exactly at the activation height", () => {
    const { upgrades } = explorer();
    expect(activeUpgrade(upgrades, 3684999)?.name).toBe("NU7");
    expect(nextUpgrade(upgrades, 3684999)?.name).toBe("NU8");
    expect(activeUpgrade(upgrades, 3685000)?.name).toBe("NU8");
    expect(nextUpgrade(upgrades, 3685000)).toBeNull();
  });
});

describe("parsing", () => {
  it("rejects malformed explorer data", () => {
    const base = explorerFixture;
    const bad: unknown[] = [
      null,
      [],
      { ...base, chain: "test" },
      { ...base, blocks: "3705070" },
      { ...base, chainSupply: { chainValueZat: -1 } },
      { ...base, valuePools: [] },
      { ...base, valuePools: [{ id: "<b>", chainValueZat: 1 }] },
      { ...base, valuePools: [{ id: "orchard", chainValueZat: 1.5 }] },
    ];
    for (const raw of bad) expect(() => parseExplorer(raw)).toThrow(DataError);
  });

  it("keeps the rest of Blockchair when one optional field is broken", () => {
    const raw = structuredClone(blockchairFixture) as { data: Record<string, unknown> };
    raw.data.hashrate_24h = "lots";
    const { data } = parseBlockchair(raw);
    expect(data.hashrate).toBeNull();
    expect(data.blocks24h).toBe(3468);
  });

  it("[A4] reads Blockchair times as UTC", () => {
    expect(parseUtc("2026-12-22 22:40:02")).toBe(Date.UTC(2026, 11, 22, 22, 40, 2));
    expect(parseUtc("yesterday")).toBeNull();
    expect(parseBlockchair(blockchairFixture).assembledAt).toBe(Date.UTC(2026, 11, 22, 22, 40, 17));
  });
});

describe("formatting", () => {
  it("[A4] words ages and never shows a negative one", () => {
    expect(age(0, 12_900)).toBe("12 s ago");
    expect(age(0, 300_000)).toBe("5 min ago");
    expect(age(0, 7_200_000)).toBe("2 h ago");
    expect(age(5000, 0)).toBe("0 s ago");
  });

  it("scales hashrate and bytes", () => {
    expect(scaled(40375612800, "Sol/s")).toBe("40.38 GSol/s");
    expect(scaled(41858, "B", 1)).toBe("41.9 kB");
    expect(scaled(0, "B")).toBe("0 B");
  });
});

describe("poller", () => {
  const ok = (value: number) => new Response(JSON.stringify(value));
  const make = () => new Poller("https://example.test", (raw) => ({ data: raw as number, assembledAt: null }), 60_000);
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("[A5] keeps the last good value and its time after a failure", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(ok(1)).mockResolvedValueOnce(new Response("", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    const poller = make();
    await poller.refresh();
    const at = poller.getSnapshot().dataAt;
    vi.advanceTimersByTime(5000);
    await poller.refresh();
    expect(poller.getSnapshot()).toMatchObject({ data: 1, dataAt: at, error: "answered with status 503" });
  });

  it("[A6] polls on its interval, stops when paused and catches up on resume", async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(ok(1)));
    vi.stubGlobal("fetch", fetchMock);
    const poller = make();
    poller.start();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    poller.stop();
    await vi.advanceTimersByTimeAsync(600_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    poller.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    poller.stop();
  });
});
