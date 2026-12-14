import { expect, test, type Page } from "@playwright/test";
import { freezeClock, installFakes, waitForReader } from "./fakes";

/**
 * From user testing: the tap-a-word tip, the last line held long enough to
 * read it, and missed words in red during "Check me".
 */

const PASSAGE = "/read/a-day-longer-than-a-year";
const WPM = 140; // "Normal"
const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const endScreen = (page: Page) => page.getByRole("region", { name: "Well read" });
const tip = (page: Page) => page.getByRole("note").filter({ hasText: "Tap any word to hear it" });

async function openReader(page: Page, recognition = false) {
  await installFakes(page, { recognition });
  await freezeClock(page);
  await page.goto(PASSAGE);
  await waitForReader(page);
}

/** Steps the clock until the text reaches the last line (status "ended"). */
async function runToLastLine(page: Page) {
  for (let i = 0; i < 200; i++) {
    if ((await stage(page).getAttribute("data-status")) === "ended") return;
    await page.clock.runFor(500);
  }
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
}

/** The hold the reader should give the last line: its words at the reading speed. */
async function expectedHoldMs(page: Page) {
  const words = await page.evaluate(() => {
    const tops = [...document.querySelectorAll<HTMLElement>("[data-i]")].map((w) => w.offsetTop);
    const last = Math.max(...tops);
    return tops.filter((t) => t === last).length;
  });
  return Math.max(900, Math.round((words * 60_000) / WPM));
}

test.describe("the tap-a-word tip", () => {
  test("shows on the first visit, and is gone for good once dismissed", async ({ page }) => {
    await openReader(page);
    await expect(tip(page)).toBeVisible();
    await tip(page).getByRole("button", { name: "Dismiss the tip" }).click();
    await expect(tip(page)).toHaveCount(0);
    await page.reload();
    await waitForReader(page);
    await expect(tip(page)).toHaveCount(0);
  });

  test("tapping a word also retires it", async ({ page }) => {
    await openReader(page);
    await page.clock.runFor(2100); // the countdown covers the text
    await page.locator('[data-i="1"]').click({ force: true });
    await expect(tip(page)).toHaveCount(0);
  });
});

test.describe("the last line is held long enough to read it", () => {
  test("without Check me: the end screen waits for the last line's reading time", async ({ page }) => {
    await openReader(page);
    await page.clock.runFor(2100); // countdown
    await runToLastLine(page);
    const hold = await expectedHoldMs(page);
    expect(hold).toBeGreaterThan(900); // longer than the old fixed pause

    await page.clock.runFor(hold - 300);
    await expect(endScreen(page)).toHaveCount(0);
    await page.clock.runFor(600);
    await expect(endScreen(page)).toBeVisible();
  });

  test("with Check me: it also waits a moment for the last word to be heard", async ({ page }) => {
    await openReader(page, true);
    await page.clock.runFor(2100);
    await stage(page).getByRole("button", { name: "Check me" }).click();
    await runToLastLine(page);
    const hold = await expectedHoldMs(page);

    await page.clock.runFor(hold + 300);
    await expect(endScreen(page)).toHaveCount(0); // the last word wasn't heard yet
    await page.clock.runFor(3000);
    await expect(endScreen(page)).toBeVisible(); // …but it doesn't wait for ever
  });
});

test("Check me: words the line passed without being heard turn red; said words don't", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openReader(page, true);
  await page.clock.runFor(2100);
  await stage(page).getByRole("button", { name: "Check me" }).click();
  await page.evaluate(() => window.__say(0, "on venus a single day", true));
  await page.clock.runFor(15_000); // several lines pass the reading line

  const color = (i: number) => page.locator(`[data-i="${i}"]`).evaluate((el) => getComputedStyle(el).color);
  const red = "rgb(179, 38, 30)";
  await expect(page.locator('[data-i="0"]')).toHaveAttribute("data-said", "");
  expect(await color(0)).not.toBe(red); // said: underlined, not red

  // A word on a passed line that was never said is red
  const missed = page.locator('[data-state="done"]:not([data-said])').first();
  await expect(missed).toBeVisible();
  await expect(missed).toHaveCSS("color", red); // after the colour's short fade

  // Words still ahead are not judged yet
  const ahead = page.locator('[data-state="ahead"]').first();
  expect(await ahead.evaluate((el) => getComputedStyle(el).color)).not.toBe(red);
});

test("without Check me nothing is red", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openReader(page);
  await page.clock.runFor(2100 + 15_000);
  const done = page.locator('[data-state="done"]').first();
  expect(await done.evaluate((el) => getComputedStyle(el).color)).not.toBe("rgb(179, 38, 30)");
});
