import { expect, test, type Page } from "@playwright/test";

/**
 * Reader flow with a fake clock: timers, requestAnimationFrame and
 * performance.now() only advance when the test says so, which makes the
 * countdown and the scroll deterministic and lets us jump to the end.
 */

const PASSAGE = "/read/a-day-longer-than-a-year";
const COUNTDOWN_MS = 3 * 700;

const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const playButton = (page: Page) => page.getByRole("button", { name: /^(Play|Pause|Done)$/ });
const progress = (page: Page) => page.getByTestId("progress");
const progressPercent = async (page: Page) =>
  parseFloat((await progress(page).evaluate((el) => (el as HTMLElement).style.width)) || "0");

/** Waits until React has hydrated and the engine has placed the text (it writes the bar width). */
async function openReader(page: Page, path = PASSAGE) {
  await page.clock.install();
  await page.goto(path);
  await expect(progress(page)).toHaveAttribute("style", /width/);
}

async function blurFocus(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

test("countdown, play, pause, restart and end", async ({ page }) => {
  await openReader(page);

  // Countdown 3 → 2 → 1, then scrolling starts
  await expect(page.getByTestId("countdown")).toHaveText("3");
  await expect(playButton(page)).toHaveText("Pause");
  await page.clock.runFor(700);
  await expect(page.getByTestId("countdown")).toHaveText("2");
  await page.clock.runFor(1400);
  await expect(page.getByTestId("countdown")).toBeHidden();
  await expect(stage(page)).toHaveAttribute("data-status", "playing");

  // The text moves and a line is highlighted
  await page.clock.runFor(5000);
  expect(await progressPercent(page)).toBeGreaterThan(0);
  await expect(page.locator('[data-i][data-state="now"]').first()).toBeVisible();

  // Pause holds the position
  await playButton(page).click();
  await expect(playButton(page)).toHaveText("Play");
  const paused = await progressPercent(page);
  await page.clock.runFor(3000);
  expect(await progressPercent(page)).toBe(paused);

  // Restart goes back to the top and counts down again
  await page.getByRole("button", { name: "Restart" }).click();
  await expect(page.getByTestId("countdown")).toHaveText("3");
  expect(await progressPercent(page)).toBe(0);

  // Run to the end
  await page.clock.runFor(COUNTDOWN_MS);
  await page.clock.runFor(60_000);
  await expect(playButton(page)).toHaveText("Done");
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
  expect(await progressPercent(page)).toBe(100);

  // "Done" plays again from the top, without a countdown (legacy behaviour)
  await playButton(page).click();
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
  await page.clock.runFor(1000);
  expect(await progressPercent(page)).toBeLessThan(10);
});

test("keyboard: Space toggles, R restarts, Escape goes home", async ({ page }) => {
  await openReader(page);
  await page.clock.runFor(COUNTDOWN_MS);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");

  await blurFocus(page);
  await page.keyboard.press("Space");
  await expect(playButton(page)).toHaveText("Play");
  await page.keyboard.press("Space");
  await expect(playButton(page)).toHaveText("Pause");

  await page.keyboard.press("r");
  await expect(page.getByTestId("countdown")).toHaveText("3");

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL("/");
});

test("speed: Fast reads quicker than Slow and is remembered", async ({ page }) => {
  await openReader(page);
  await expect(page.getByRole("button", { name: "Normal" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Restart" }).click();
  await page.clock.runFor(COUNTDOWN_MS + 10_000);
  const slow = await progressPercent(page);

  await page.getByRole("button", { name: "Fast" }).click();
  await page.getByRole("button", { name: "Restart" }).click();
  await page.clock.runFor(COUNTDOWN_MS + 10_000);
  const fast = await progressPercent(page);

  expect(fast / slow).toBeCloseTo(170 / 110, 1);
  expect(await page.evaluate(() => localStorage.getItem("wpm"))).toBe("170");

  await page.reload();
  await expect(page.getByRole("button", { name: "Fast" })).toHaveAttribute("aria-pressed", "true");
});

test("unknown passage shows the not-found page and is not indexed", async ({ page }) => {
  // With Cache Components the 404 is streamed, so the HTTP status is 200.
  // Next.js marks the page noindex instead (see src/app/read/[passageId]/page.tsx).
  await page.goto("/read/not-a-real-passage");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("region", { name: "Reading stage" })).toHaveCount(0);
});

test("home page lists every passage and links to the reader", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Passages" }).getByRole("link")).toHaveCount(32);
  await page.getByRole("link", { name: "A day longer than a year" }).click();
  await expect(page).toHaveURL(PASSAGE);
  await expect(page.getByRole("heading", { name: "A day longer than a year" })).toBeVisible();
});
