import { expect, test, type Page } from "@playwright/test";
import {
  expectToast,
  freezeClock,
  installFakes,
  progressPercent,
  startReading,
  stepUntilUrl,
  waitForReader,
  type FakeOptions,
} from "./fakes";

/**
 * Speech in the reader, with the fake Web Speech APIs from ./fakes.
 * Real voices and microphones still need the manual check (README steps
 * 5–8) in Chrome or Edge.
 */

const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const listen = (page: Page) => stage(page).getByRole("button", { name: "Listen" });
const checkMe = (page: Page) => stage(page).getByRole("button", { name: "Check me" });
const said = (page: Page) => page.locator("[data-i][data-said]");

async function openPlaying(page: Page, fakes: FakeOptions = { recognition: true }) {
  await installFakes(page, fakes);
  await freezeClock(page);
  await page.goto("/read/a-day-longer-than-a-year");
  await waitForReader(page);
  await startReading(page);
  await page.clock.runFor(2100);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
}

const lastSpoken = (page: Page) => page.evaluate(() => window.__speech.spoken.at(-1));

test("tapping a word pauses and speaks it slowly", async ({ page }) => {
  await openPlaying(page);
  // force: the word is scrolling, so it never becomes "stable" for Playwright's
  // actionability check. It is still a real mouse click at the word.
  await page.locator('[data-i="1"]').click({ force: true }); // "Venus,"
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  const spoken = await lastSpoken(page);
  expect(spoken).toMatchObject({ text: "Venus", lang: "en-US" });
  expect(spoken?.rate).toBeCloseTo(0.8); // stored as a 32-bit float by the browser
});

test("Listen reads the passage, and stops on a second press or at the end", async ({ page }) => {
  await openPlaying(page);

  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "true");
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  const spoken = await lastSpoken(page);
  expect(spoken?.rate).toBeCloseTo(0.95);
  expect(spoken?.text).toMatch(/^On Venus, a single day lasts longer than a whole year\.[\s\S]*hot enough to melt lead\.$/);

  // Finishes on its own
  await page.evaluate(() => window.__finishSpeech());
  await expect(listen(page)).toHaveAttribute("aria-pressed", "false");

  // Second press stops it
  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "true");
  const before = await page.evaluate(() => window.__speech.cancelled);
  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.__speech.cancelled)).toBeGreaterThan(before);
});

test("Listen highlights the spoken word and keeps it on the reading line", async ({ page }) => {
  await openPlaying(page);
  await listen(page).click();
  const text = (await lastSpoken(page))!.text;
  const before = await progressPercent(page);

  // The voice reaches "Stranger" (later in the passage): it is highlighted and scrolled to.
  await page.evaluate((i) => window.__boundary(i), text.indexOf("Stranger"));
  const stranger = page.locator("[data-i][data-spoken]");
  await expect(stranger).toHaveCount(1);
  await expect(stranger).toHaveText("Stranger");
  expect(await progressPercent(page)).toBeGreaterThan(before);

  // The next word takes over the highlight
  await page.evaluate((i) => window.__boundary(i), text.indexOf("still,"));
  await expect(page.locator("[data-i][data-spoken]")).toHaveText("still,");

  // At the end the highlight goes away
  await page.evaluate(() => window.__finishSpeech());
  await expect(page.locator("[data-i][data-spoken]")).toHaveCount(0);
});

test("Check me underlines spoken words, and restart clears them", async ({ page }) => {
  await openPlaying(page);

  await checkMe(page).click();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "true");
  await expectToast(page, "Listening: read out loud.");
  await expect(checkMe(page)).toContainText("Check me · 0");

  // Interim result: the last word is held back until it is final
  await page.evaluate(() => window.__say(0, "on venus a single", false));
  await expect(said(page)).toHaveCount(3);
  await page.evaluate(() => window.__say(0, "on venus a single day", true));
  await expect(said(page)).toHaveCount(5);
  await expect(page.locator('[data-i="4"]')).toHaveAttribute("data-said", "");
  await expect(checkMe(page)).toContainText("Check me · 5");

  // Restart (R) clears the marks but keeps listening
  await page.locator("body").press("r");
  await expect(said(page)).toHaveCount(0);
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.__say(0, "on venus", true));
  await expect(said(page)).toHaveCount(2);

  // Pressing again stops recognition
  await checkMe(page).click();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.__recognition()?.aborted)).toBe(true);
});

test("a blocked microphone explains itself beside the controls, switches Check me off, and stops marking", async ({ page }) => {
  await openPlaying(page);
  await checkMe(page).click();
  await page.evaluate(() => window.__failRecognition("not-allowed"));
  const note = stage(page).getByRole("status").filter({ hasText: "The microphone is blocked on this page." });
  await expect(note).toBeVisible();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");
  // No working mic, so nothing turns red as the reading goes on
  await page.clock.runFor(15_000);
  await expect(page.locator("[data-marking]")).toHaveCount(0);
  // The note stays until dismissed (not a 4-second toast)
  await page.clock.runFor(10_000);
  await expect(note).toBeVisible();
  await note.getByRole("button", { name: "Dismiss" }).click();
  await expect(note).toHaveCount(0);
});

test("Check me switched on mid-passage judges only from there", async ({ page }) => {
  await openPlaying(page);
  await page.clock.runFor(12_000); // a few lines in, without Check me
  await checkMe(page).click();
  await page.clock.runFor(5000);
  // Lines read before Check me was on are not red; lines passed since, unheard, are
  await expect(page.locator('[data-i="0"]')).toHaveAttribute("data-unjudged", "");
  const red = await page.locator("[data-marking] [data-state=done]:not([data-said]):not([data-unjudged])").count();
  expect(red).toBeGreaterThan(0);
  await expect(page.locator('[data-i="0"]')).not.toHaveCSS("color", "rgb(179, 38, 30)");
});

test("Read aloud switches Check me on, then counts down", async ({ page }) => {
  await installFakes(page, { recognition: true });
  await freezeClock(page);
  await page.goto("/read/a-day-longer-than-a-year");
  await waitForReader(page);
  await startReading(page, { aloud: true });
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "true");
  await expect(stage(page)).toHaveAttribute("data-status", "countdown");
  await page.clock.runFor(2100);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
});

test("Listen switches Check me off, so the voice isn't counted as the reader's", async ({ page }) => {
  await openPlaying(page);
  await checkMe(page).click();
  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "true");
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");
});

test("without speech recognition, Check me explains and the reader keeps working", async ({ page }) => {
  await openPlaying(page, { recognition: false });
  await checkMe(page).click();
  await expect(stage(page).getByRole("status").filter({ hasText: "“Check me” needs Chrome or Edge." })).toBeVisible();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");

  await stage(page).getByRole("button", { name: "Pause" }).click();
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await page.locator('[data-i="1"]').click();
  expect((await lastSpoken(page))?.text).toBe("Venus");
});

test("leaving the reader stops speech", async ({ page }) => {
  await openPlaying(page);
  await listen(page).click(); // pauses the reading
  const cancelled = await page.evaluate(() => window.__speech.cancelled);
  await page.locator("body").press("Escape"); // paused: Escape leaves
  await stepUntilUrl(page, "/");
  expect(await page.evaluate(() => window.__speech.cancelled)).toBeGreaterThan(cancelled);
});

test("leaving the reader stops recognition", async ({ page }) => {
  await openPlaying(page);
  await checkMe(page).click();
  await page.locator("body").press("Escape"); // reading: pauses first
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await page.locator("body").press("Escape");
  await stepUntilUrl(page, "/");
  expect(await page.evaluate(() => window.__recognition()?.aborted)).toBe(true);
});

for (const [name, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["mobile", { width: 390, height: 844 }],
] as const) {
  test(`messages never cover the reader controls (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openPlaying(page);
    await checkMe(page).click();
    await expectToast(page, "Listening: read out loud.");
    // A normal click (no force): fails if the toast is on top of the button.
    await stage(page).getByRole("button", { name: "Pause" }).click({ timeout: 2000 });
    await expect(stage(page)).toHaveAttribute("data-status", "paused");
  });
}
