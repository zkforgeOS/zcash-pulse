import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { blockchairFixture, explorerFixture } from "../src/lib/fixtures";

const EXPLORER = "https://mainnet.zcashexplorer.app/api/v1/blockchain-info";
const BLOCKCHAIR = "https://api.blockchair.com/zcash/stats";
const START = new Date("2026-12-22T22:40:30Z");

interface Reply {
  status: number;
  body: unknown;
}

/** Answers both sources from memory, counts requests and fixes the clock. */
async function open(page: Page, start: { explorer?: Reply; blockchair?: Reply } = {}) {
  const state = {
    explorer: start.explorer ?? { status: 200, body: explorerFixture },
    blockchair: start.blockchair ?? { status: 200, body: blockchairFixture },
    calls: { explorer: 0, blockchair: 0 },
  };
  const serve = (key: "explorer" | "blockchair", url: string) =>
    page.route(url, (route) => {
      state.calls[key] += 1;
      const { status, body } = state[key];
      return route.fulfill({ status, json: body, headers: { "access-control-allow-origin": "*" } });
    });
  await serve("explorer", EXPLORER);
  await serve("blockchair", BLOCKCHAIR);
  // Frozen: time moves only when a test runs the clock.
  await page.clock.install({ time: START.getTime() - 1000 });
  await page.clock.pauseAt(START);
  await page.goto("/");
  return state;
}

const down: Reply = { status: 503, body: {} };
const section = (page: Page, name: string) => page.getByRole("region", { name });

test("[A1] shows the observed interval beside the target of the active upgrade", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("observed")).toHaveText("24.9 s");
  await expect(page.getByTestId("target")).toHaveText("25 s, ZIP 218");
  await expect(section(page, "Block interval, last 24 hours")).toContainText("3,468, 3,456 at target");
});

test("[A1] assumes no target for an upgrade it does not know", async ({ page }) => {
  const body = { ...explorerFixture, upgrades: { ...explorerFixture.upgrades, deadbeef: { name: "NU9", activationheight: 3700000, status: "active" } } };
  await open(page, { explorer: { status: 200, body } });
  await expect(page.getByTestId("active")).toHaveText("NU9");
  await expect(page.getByTestId("target")).toHaveText("Not known to this application");
  await expect(page.getByTestId("observed")).toHaveText("24.9 s");
});

test("[A2] shows exact supply, balances and shares from the explorer", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("supply")).toContainText("17,110,350.67120096");
  await expect(page.locator("[data-pool]")).toHaveCount(7);
  const ironwood = page.locator('[data-pool="ironwood"]');
  await expect(ironwood).toContainText("4,429,519.40495688");
  await expect(ironwood).toContainText("25.89%");
  await expect(page.locator('[data-pool="orchard"]')).toContainText("1.37%");
  await expect(page.getByText("add up to the supply exactly")).toBeVisible();
  await expect(page.locator("body")).not.toContainText("3,389,165");
});

test("[A3] names the active upgrade and says when none is scheduled", async ({ page }) => {
  await open(page);
  await expect(page.getByTestId("active")).toHaveText("NU8");
  await expect(page.getByTestId("next")).toHaveText("None scheduled");
});

test("[A3] shows the next upgrade before its activation height", async ({ page }) => {
  await open(page, { explorer: { status: 200, body: { ...explorerFixture, blocks: 3681544 } } });
  await expect(page.getByTestId("active")).toHaveText("NU7");
  await expect(page.getByTestId("next")).toHaveText("NU8");
  await expect(section(page, "Network upgrades")).toContainText("in 3,456 blocks, about 24 h at the target interval");
});

test("[A4] names a source for every group and lets the age advance", async ({ page }) => {
  await open(page);
  const height = section(page, "Block height");
  await expect(height).toContainText("Zcash Explorer, 0 s ago");
  await expect(height).toContainText("Blockchair, 13 s ago");
  await page.clock.runFor(10_000);
  await expect(height).toContainText("Zcash Explorer, 10 s ago");
  await expect(height).toContainText("Blockchair, 23 s ago");
  for (const region of await page.getByRole("region").all()) await expect(region).toContainText(/(Zcash Explorer|Blockchair), \d+ s ago/);
  await expect(section(page, "Mining and activity").locator(".prov")).toHaveCount(6);
});

test("[A5] keeps Blockchair values when the explorer is down", async ({ page }) => {
  await open(page, { explorer: down });
  await expect(page.getByTestId("height")).toHaveText("Unavailable");
  await expect(page.getByTestId("supply")).toHaveText("Unavailable");
  await expect(page.getByTestId("target")).toHaveText("Unavailable");
  await expect(page.getByTestId("observed")).toHaveText("24.9 s");
  await expect(page.getByText("Unavailable: answered with status 503")).toBeVisible();
});

test("[A5] keeps explorer values when Blockchair is down", async ({ page }) => {
  await open(page, { blockchair: { status: 200, body: { data: null } } });
  await expect(page.getByTestId("observed")).toHaveText("Unavailable");
  await expect(page.getByTestId("height")).toHaveText("3,705,070");
  await expect(page.getByTestId("target")).toHaveText("25 s, ZIP 218");
  await expect(page.getByText("sent data this page does not recognise")).toBeVisible();
});

test("[A5] keeps old values with their age after a later failure", async ({ page }) => {
  const state = await open(page);
  await expect(page.getByTestId("height")).toHaveText("3,705,070");
  state.explorer = down;
  await page.clock.runFor(61_000);
  await expect(page.getByText("Showing older values: answered with status 503")).toBeVisible();
  await expect(page.getByTestId("height")).toHaveText("3,705,070");
  await expect(section(page, "Block height")).toContainText("Zcash Explorer, 61 s ago");
});

test("[A6] refreshes both sources on request, with a pause between requests", async ({ page }) => {
  const state = await open(page);
  await expect(page.getByTestId("height")).toHaveText("3,705,070");
  state.explorer = { status: 200, body: { ...explorerFixture, blocks: 3705071 } };
  const button = page.getByRole("button");
  await expect(button).toHaveText("Refresh now");
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("height")).toHaveText("3,705,071");
  await expect.poll(() => state.calls).toEqual({ explorer: 2, blockchair: 2 });
  await expect(button).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Enter");
  await page.clock.runFor(11_000);
  expect(state.calls).toEqual({ explorer: 2, blockchair: 2 });
  await expect(button).toHaveText("Refresh now");
});

test("[A6] refreshes by itself at 60 and 120 seconds and pauses while hidden", async ({ page }) => {
  const state = await open(page);
  await expect(page.getByTestId("observed")).toHaveText("24.9 s");
  await expect(page.getByTestId("height")).toHaveText("3,705,070");
  await page.clock.runFor(61_000);
  await expect.poll(() => state.calls).toEqual({ explorer: 2, blockchair: 1 });
  await expect(page.getByText("Requesting")).toHaveCount(0);
  await page.clock.runFor(61_000);
  await expect.poll(() => state.calls).toEqual({ explorer: 3, blockchair: 2 });
  await expect(page.getByText("Requesting")).toHaveCount(0);

  const setHidden = (hidden: boolean) =>
    page.evaluate((value) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => value });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await setHidden(true);
  await page.clock.runFor(300_000);
  expect(state.calls).toEqual({ explorer: 3, blockchair: 2 });
  await setHidden(false);
  await expect.poll(() => state.calls).toEqual({ explorer: 4, blockchair: 3 });
});

for (const reply of [undefined, down]) {
  test(`[A7] is accessible and fits 360 px, ${reply ? "with sources down" : "with data"}`, async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await open(page, { explorer: reply, blockchair: reply });
    await expect(page.getByTestId("height")).toHaveText(reply ? "Unavailable" : "3,705,070");
    if (!reply) await page.getByText("Activation history").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await page.clock.resume();
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  });
}

test("live sources give data or a plain message", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("height")).toHaveText(/^([\d,]{9,}|Unavailable)$/, { timeout: 20_000 });
  await expect(page.getByTestId("observed")).toHaveText(/^([\d.]+ s|Unavailable)$/, { timeout: 20_000 });
});
