import { expect, test, type Page } from "@playwright/test";
import { freezeClock, progressPercent, startReading, stepUntilUrl, waitForReader } from "./fakes";

/**
 * The reader with a frozen clock: timers, requestAnimationFrame and
 * performance.now() only advance with clock.runFor, so the countdown and the
 * scroll are deterministic.
 */

const PASSAGE = "/read/a-day-longer-than-a-year";
const COUNTDOWN_MS = 3 * 700;

const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const playButton = (page: Page) => stage(page).getByRole("button", { name: /^(Play|Pause|Read again)$/ });
const scrubber = (page: Page) => page.getByRole("slider", { name: "Reading progress" });

async function openReader(page: Page, path = PASSAGE) {
  await freezeClock(page);
  await page.goto(path);
  await waitForReader(page);
}

test("opens calm; Start reading counts down, then play, pause, restart and end", async ({ page }) => {
  await openReader(page);

  // Nothing moves until the reader chooses (ADR-35)
  await expect(stage(page)).toHaveAttribute("data-status", "idle");
  await page.clock.runFor(5000);
  expect(await progressPercent(page)).toBe(0);
  await expect(stage(page).getByRole("button", { name: "Read aloud" })).toBeVisible();
  await startReading(page);

  await expect(page.getByTestId("countdown")).toHaveText("3");
  await expect(stage(page)).toHaveAttribute("data-status", "countdown");
  await page.clock.runFor(700);
  await expect(page.getByTestId("countdown")).toHaveText("2");
  await page.clock.runFor(1400);
  await expect(page.getByTestId("countdown")).toBeHidden();
  await expect(stage(page)).toHaveAttribute("data-status", "playing");

  await page.clock.runFor(5000);
  expect(await progressPercent(page)).toBeGreaterThan(0);
  await expect(page.locator('[data-i][data-state="now"]').first()).toBeVisible();
  await expect(page.getByText(/^0:0[45]$/)).toBeVisible(); // elapsed label

  await playButton(page).click();
  await expect(playButton(page)).toHaveAccessibleName("Play");
  const paused = await progressPercent(page);
  await page.clock.runFor(3000);
  expect(await progressPercent(page)).toBe(paused);

  await page.getByRole("button", { name: "Restart (R)" }).click();
  await expect(page.getByTestId("countdown")).toHaveText("3");
  expect(await progressPercent(page)).toBe(0);

  await page.clock.runFor(COUNTDOWN_MS + 60_000);
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
  expect(await progressPercent(page)).toBe(100);
  await expect(page.getByRole("region", { name: "Well read" })).toBeVisible();
});

test("seek: drag the scrubber, keys on the scrubber, and ←/→ on the page", async ({ page }) => {
  await openReader(page);

  // Dragging to the middle of the bar jumps there and cancels the countdown.
  const box = (await scrubber(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  expect(await progressPercent(page)).toBeGreaterThanOrEqual(48);
  expect(await progressPercent(page)).toBeLessThanOrEqual(52);
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await expect(page.getByTestId("countdown")).toHaveCount(0);

  // Keyboard on the slider
  await scrubber(page).focus();
  await page.keyboard.press("Home");
  expect(await progressPercent(page)).toBe(0);
  await page.keyboard.press("ArrowRight");
  expect(await progressPercent(page)).toBe(5);

  // ←/→ anywhere else on the page
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  expect(await progressPercent(page)).toBe(15);
  await page.keyboard.press("ArrowLeft");
  expect(await progressPercent(page)).toBe(10);

  // Seeking while playing keeps playing
  await playButton(page).click();
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
  await scrubber(page).focus();
  await page.keyboard.press("ArrowRight");
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
});

test.describe("reduced motion", () => {
  test.use({ reducedMotion: "reduce" });

  test("skips the countdown: the reader waits, idle, for Play", async ({ page }) => {
    await openReader(page);
    await expect(stage(page)).toHaveAttribute("data-status", "idle");
    await expect(page.getByTestId("countdown")).toHaveCount(0);
    await page.clock.runFor(5000);
    expect(await progressPercent(page)).toBe(0); // nothing moved on its own

    await playButton(page).click();
    await expect(stage(page)).toHaveAttribute("data-status", "playing");
    await page.clock.runFor(2000);
    expect(await progressPercent(page)).toBeGreaterThan(0);

    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press("r");
    await expect(stage(page)).toHaveAttribute("data-status", "idle");
    expect(await progressPercent(page)).toBe(0);
  });
});

test("keyboard: Space starts and toggles (also on a focused button), ↑/↓ move a line, R restarts, Escape pauses then goes home", async ({ page }) => {
  await openReader(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space"); // from idle: the countdown
  await expect(stage(page)).toHaveAttribute("data-status", "countdown");
  await page.clock.runFor(COUNTDOWN_MS);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");

  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space");
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await page.keyboard.press("Space");
  await expect(stage(page)).toHaveAttribute("data-status", "playing");

  // Space on a focused stage button is still play/pause (it doesn't press the button)
  await stage(page).getByRole("button", { name: "Listen" }).focus();
  await page.keyboard.press("Space");
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await expect(stage(page).getByRole("button", { name: "Listen" })).toHaveAttribute("aria-pressed", "false");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  // ↓ moves one line on, ↑ back
  const before = await progressPercent(page);
  await page.keyboard.press("ArrowDown");
  expect(await progressPercent(page)).toBeGreaterThan(before);
  await page.keyboard.press("ArrowUp");
  expect(await progressPercent(page)).toBeLessThanOrEqual(before);

  await page.keyboard.press("r");
  await expect(page.getByTestId("countdown")).toHaveText("3");
  await page.clock.runFor(COUNTDOWN_MS);

  await page.keyboard.press("Escape"); // reading: pauses first
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await page.keyboard.press("Escape"); // then leaves
  await stepUntilUrl(page, "/");
});

test("speed: Fast reads quicker than Slow and is remembered", async ({ page }) => {
  await openReader(page);
  await expect(page.getByRole("button", { name: "Normal" })).toHaveAttribute("aria-pressed", "true");

  await page.getByRole("button", { name: "Slow" }).click();
  await page.getByRole("button", { name: "Restart (R)" }).click();
  await page.clock.runFor(COUNTDOWN_MS + 10_000);
  const slow = await progressPercent(page);

  await page.getByRole("button", { name: "Fast" }).click();
  await page.getByRole("button", { name: "Restart (R)" }).click();
  await page.clock.runFor(COUNTDOWN_MS + 10_000);
  const fast = await progressPercent(page);

  expect(fast / slow).toBeCloseTo(170 / 110, 1);
  expect(await page.evaluate(() => localStorage.getItem("wpm"))).toBe("170");
  await page.reload();
  await waitForReader(page);
  await expect(page.getByRole("button", { name: "Fast" })).toHaveAttribute("aria-pressed", "true");
});

test("text size: larger and smaller, and remembered", async ({ page }) => {
  await openReader(page);
  const title = page.getByRole("heading", { name: "A day longer than a year" });
  const size = async () => parseFloat(await title.evaluate((el) => getComputedStyle(el).fontSize));

  const before = await size();
  await page.getByRole("button", { name: "Larger text" }).click();
  expect(await size()).toBeGreaterThan(before);
  await page.getByRole("button", { name: "Larger text" }).click();
  await expect(page.getByRole("button", { name: "Larger text" })).toBeDisabled(); // largest size
  expect(await page.evaluate(() => localStorage.getItem("textScale"))).toBe("1.3");

  await page.reload();
  await waitForReader(page);
  expect(await size()).toBeGreaterThan(before);
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Smaller text" }).click();
  await expect(page.getByRole("button", { name: "Smaller text" })).toBeDisabled();
  expect(await size()).toBeLessThan(before);
});

test("Previous goes back through the passages read in this tab", async ({ page }) => {
  await openReader(page);
  await expect(stage(page).getByRole("button", { name: "Previous passage" })).toHaveCount(0); // nothing to go back to

  await stage(page).getByRole("button", { name: "Next passage" }).click();
  await stepUntilUrl(page, /\/read\/(?!a-day-longer-than-a-year)/);
  const second = new URL(page.url()).pathname;
  await waitForReader(page);

  await expect(stage(page).getByRole("button", { name: "Previous passage" })).toBeEnabled();
  await stage(page).getByRole("button", { name: "Previous passage" }).click();
  await stepUntilUrl(page, PASSAGE);
  await waitForReader(page);

  // Next after Previous goes forward to the same passage, not a new one
  await stage(page).getByRole("button", { name: "Next passage" }).click();
  await stepUntilUrl(page, second);
});

test("theme: the toggle switches to dark everywhere and remembers it", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openReader(page);
  await expect(page.locator("html")).not.toHaveClass(/dark/);

  await stage(page).getByRole("button", { name: "Theme" }).click();
  await page.clock.runFor(100); // the menu opens on a frame (frozen clock)
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(await page.evaluate(() => localStorage.getItem("theme"))).toBe("dark");

  await page.goto("/");
  await expect(page.locator("html")).toHaveClass(/dark/);
});

test("unknown passage shows the book's not-found page, with a way back, and is not indexed", async ({ page }) => {
  // With Cache Components the 404 is streamed, so the HTTP status is 200 (ADR-5).
  await page.goto("/read/not-a-real-passage");
  await expect(page.getByRole("heading", { name: "This passage isn’t in the library" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to the library" })).toHaveAttribute("href", "/");
  await expect(page.locator('meta[name="robots"]').first()).toHaveAttribute("content", /noindex/);
  await expect(page.getByRole("region", { name: "Reading stage" })).toHaveCount(0);
});
