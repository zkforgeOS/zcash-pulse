import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import recorded from "../src/data/explorer.json" with { type: "json" };
import { blockchairFixture } from "../src/lib/fixtures";
import { share, zec } from "../src/lib/format";

const BLOCKCHAIR = "https://api.blockchair.com/zcash/stats";
const START = new Date("2026-12-22T22:40:30Z");

interface Reply {
  status: number;
  body: unknown;
}

/** Answers Blockchair from memory, counts requests and freezes the clock. */
async function open(page: Page, reply: Reply = { status: 200, body: blockchairFixture }) {
  const state = { reply, calls: 0, explorerCalls: 0 };
  page.on("request", (request) => {
    if (request.url().includes("zcashexplorer")) state.explorerCalls += 1;
  });
  await page.route(BLOCKCHAIR, (route) => {
    state.calls += 1;
    return route.fulfill({ status: state.reply.status, json: state.reply.body, headers: { "access-control-allow-origin": "*" } });
  });
  // Frozen: time moves only when a test runs the clock.
  await page.clock.install({ time: START.getTime() - 1000 });
  await page.clock.pauseAt(START);
  await page.goto("/");
  return state;
}

const withData = (change: Record<string, unknown>): Reply => ({ status: 200, body: { ...blockchairFixture, data: { ...blockchairFixture.data, ...change } } });
const down: Reply = { status: 503, body: {} };
const section = (page: Page, name: string) => page.getByRole("region", { name });

test("[A1] shows the observed interval beside the target of the active upgrade", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("observed")).toHaveText("24.9 s");
  await expect(page.getByTestId("target")).toHaveText("25 s, ZIP 218");
  await expect(section(page, "Block interval, last 24 hours")).toContainText("3,468, 3,456 at target");
});

test("[A2] shows exact supply, balances and shares from the explorer snapshot", async ({ page }) => {
  const state = await open(page);
  const { chainSupply, valuePools } = recorded.response;
  const supply = BigInt(chainSupply.chainValueZat);
  await expect(page.getByTestId("supply")).toContainText(zec(supply));
  await expect(page.locator("[data-pool]")).toHaveCount(valuePools.length);
  for (const pool of valuePools) {
    const row = page.locator(`[data-pool="${pool.id}"]`);
    await expect(row).toContainText(zec(BigInt(pool.chainValueZat)));
    await expect(row).toContainText(share(BigInt(pool.chainValueZat), supply));
  }
  await expect(page.getByText("add up to the supply exactly")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("3,389,165");
  expect(state.explorerCalls).toBe(0);
});

test("[A3] names the active upgrade and says when none is scheduled", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("active")).toHaveText("NU8");
  await expect(page.getByTestId("next")).toHaveText("None scheduled");
});

test("[A3] shows the next upgrade before its activation height", async ({ page }) => {
  await open(page, withData({ best_block_height: 3681544 }));
  await expect(page.getByTestId("active")).toHaveText("NU7");
  await expect(page.getByTestId("next")).toHaveText("NU8");
  await expect(section(page, "Network upgrades")).toContainText("in 3,456 blocks, about 24 h at the target interval");
});

test("[A4] names a source and age for every group and dates the snapshot", async ({ page }) => {
  await open(page);
  const height = section(page, "Block height");
  await expect(height).toContainText("Blockchair, 13 s ago");
  await page.clock.runFor(10_000);
  await expect(height).toContainText("Blockchair, 23 s ago");
  const regions = await page.getByRole("region").all();
  expect(regions).toHaveLength(5);
  for (const region of regions) await expect(region).toContainText(/(Blockchair|Zcash Explorer snapshot), .*ago/);
  const date = recorded.takenAt.slice(0, 16).replace("T", " ");
  for (const name of ["Block interval, last 24 hours", "Supply by pool", "Network upgrades"]) {
    await expect(section(page, name)).toContainText(`Zcash Explorer snapshot, ${date} UTC`);
  }
  await expect(page.getByText("Snapshot, not live")).toBeVisible();
});

test("[A5] keeps the snapshot on screen when Blockchair is down", async ({ page }) => {
  await open(page, down);
  await expect(page.getByTestId("height")).toHaveText("Unavailable");
  await expect(page.getByTestId("observed")).toHaveText("Unavailable");
  await expect(page.getByTestId("supply")).toContainText("ZEC issued");
  await expect(page.getByTestId("target")).toHaveText("25 s, ZIP 218");
  await expect(page.getByText("Unavailable: answered with status 503")).toBeVisible();
});

test("[A5] keeps old values with their age after a later failure", async ({ page }) => {
  const state = await open(page);
  await expect(page.getByTestId("height")).toHaveText("3,705,052");
  state.reply = { status: 200, body: { data: null } };
  await page.clock.runFor(121_000);
  await expect(page.getByText("Showing older values: sent data this page does not recognise")).toBeVisible();
  await expect(page.getByTestId("height")).toHaveText("3,705,052");
  await expect(section(page, "Block height")).toContainText("Blockchair, 2 min ago");
});

test("[A6] refreshes the live source on request, with a pause between requests", async ({ page }) => {
  const state = await open(page);
  await expect(page.getByTestId("height")).toHaveText("3,705,052");
  state.reply = withData({ best_block_height: 3705053 });
  const button = page.getByRole("button");
  await expect(button).toHaveText("Refresh now");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("height")).toHaveText("3,705,053");
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await page.clock.runFor(11_000);
  expect(state.calls).toBe(2);
  await expect(button).toHaveText("Refresh now");
});

test("[A6] refreshes the live source every 120 seconds and pauses while hidden", async ({ page }) => {
  const state = await open(page);
  await expect(page.getByTestId("height")).toHaveText("3,705,052");
  await page.clock.runFor(119_000);
  expect(state.calls).toBe(1);
  await page.clock.runFor(2000);
  await expect.poll(() => state.calls).toBe(2);
  await expect(page.getByText("Requesting")).toHaveCount(0);

  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await page.clock.runFor(300_000);
  expect(state.calls).toBe(2);
  await setHidden(false);
  await expect.poll(() => state.calls).toBe(3);
});

for (const reply of [undefined, down]) {
  test(`[A7] is accessible and fits 360 px, ${reply ? "with Blockchair down" : "with data"}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await open(page, reply);
    await expect(page.getByTestId("height")).toHaveText(reply ? "Unavailable" : "3,705,052");
    await page.getByText("Activation history").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.clock.resume();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });
}

test("live source gives data or a plain message", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("height")).toHaveText(/^([\d,]{9,}|Unavailable)$/, { timeout: 20_000 });
  await expect(page.getByTestId("observed")).toHaveText(/^([\d.]+ s|Unavailable)$/, { timeout: 20_000 });
});
