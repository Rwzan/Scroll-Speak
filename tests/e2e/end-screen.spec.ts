import { expect, test, type Page } from "@playwright/test";
import { freezeClock, installFakes, startReading, stepUntilUrl, waitForReader } from "./fakes";

/** The "Well read" screen after the last line, with fake speech and a frozen clock. */

const PASSAGE = "/read/a-day-longer-than-a-year";
const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const endScreen = (page: Page) => page.getByRole("region", { name: "Well read" });

async function readToTheEnd(page: Page, beforeEnd?: () => Promise<void>) {
  await installFakes(page, { recognition: true });
  await freezeClock(page);
  await page.goto(PASSAGE);
  await waitForReader(page);
  await startReading(page);
  await page.clock.runFor(2100); // countdown
  await beforeEnd?.();
  await page.clock.runFor(60_000); // the whole passage, and the hold on the last line
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
  // With Check me on, the reader may wait a little longer for the last word (ADR-27):
  // that timer starts after a render, so keep the clock moving until the screen shows.
  for (let i = 0; i < 20 && !(await endScreen(page).isVisible()); i++) await page.clock.runFor(500);
  await expect(endScreen(page)).toBeVisible();
}

test("opens at the top on Well read, shows the vocabulary with Arabic, and speaks a word", async ({ page }) => {
  await readToTheEnd(page);
  await expect(endScreen(page).getByRole("heading", { name: "Well read" })).toBeFocused();
  await expect(endScreen(page).getByRole("heading", { name: "Well read" })).toBeInViewport();
  await expect(endScreen(page).getByText(/^Answer the question, then meet three useful words/)).toBeVisible();
  await expect(endScreen(page).getByRole("heading", { name: "Words from the passage" })).toBeVisible();
  // The stage behind is out of reach
  expect(await stage(page).getByRole("button", { name: "Listen" }).evaluate((el) => el.closest("[inert]") !== null)).toBe(true);
  await expect(endScreen(page).getByRole("button", { name: /^Hear / })).toHaveCount(3);
  await expect(endScreen(page).getByText("محور")).toBeVisible();
  await expect(endScreen(page).getByText("the imaginary line an object spins around")).toBeVisible();
  // Without "Check me" there is no practise list
  await expect(endScreen(page).getByRole("heading", { name: "Words to practise" })).toHaveCount(0);

  await endScreen(page).getByRole("button", { name: "Hear axis" }).click();
  const spoken = await page.evaluate(() => window.__speech.spoken.at(-1));
  expect(spoken?.text).toBe("axis");
  expect(spoken?.rate).toBeCloseTo(0.8);
});

test("saving a vocabulary word puts it in My words", async ({ page }) => {
  await readToTheEnd(page);
  await endScreen(page).getByRole("button", { name: "Save axis to my words" }).click();
  await expect(endScreen(page).getByRole("button", { name: "Remove axis from my words" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(endScreen(page).getByText("Saved to My words")).toBeVisible();
  await expect(endScreen(page).getByText("Saved axis to My words.")).toBeAttached(); // for screen readers

  await endScreen(page).getByRole("link", { name: "My words" }).click();
  await stepUntilUrl(page, "/words");
  await expect(page.getByText("محور")).toBeVisible();
  await expect(page.getByText("Vocabulary", { exact: true })).toBeVisible();
});

test("with Check me: the score, the words to practise, and saving one", async ({ page }) => {
  await readToTheEnd(page, async () => {
    await stage(page).getByRole("button", { name: "Check me" }).click();
    await page.evaluate(() => window.__say(0, "on venus a single day", true));
  });
  await expect(endScreen(page).getByText(/^Check me heard 5 of \d+ words\. Missed words are only a hint/)).toBeVisible();

  const practise = endScreen(page).getByRole("region", { name: "Words to practise" });
  await expect(practise).toBeVisible();
  // Said words and short function words are not listed; missed content words are
  await expect(practise.getByText("Venus", { exact: true })).toHaveCount(0);
  await expect(practise.getByText("the", { exact: true })).toHaveCount(0);
  await expect(practise.getByText("lasts", { exact: true })).toBeVisible();

  await practise.getByRole("button", { name: "Save lasts to my words" }).click();
  await expect(practise.getByRole("button", { name: "Remove lasts from my words" })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ss:words") ?? "{}"));
  expect(stored.words).toEqual([expect.objectContaining({ term: "lasts", source: "missed", box: 1 })]);
});

test("finishing a passage counts for the library, the topic and the streak", async ({ page }) => {
  await readToTheEnd(page);
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("ss:history") ?? "{}"));
  expect(history.readings).toEqual([
    expect.objectContaining({ passageId: "a-day-longer-than-a-year", topicId: "space" }),
  ]);

  await endScreen(page).getByRole("button", { name: "Back to the library" }).click();
  await stepUntilUrl(page, "/");
  await expect(page.getByText("8 chapters · 32 passages · 1 read")).toBeVisible();
  await expect(page.getByRole("region", { name: "Space", exact: true }).getByText("1 of 4 read").locator("visible=true")).toBeVisible();
  await expect(page.getByRole("link", { name: "1-day streak (your progress)" })).toBeVisible();
});

test("Space does nothing on the end screen; Read it again restarts", async ({ page }) => {
  await readToTheEnd(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space");
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
  await expect(endScreen(page)).toBeVisible();

  await endScreen(page).getByRole("button", { name: "Read it again" }).click();
  await expect(endScreen(page)).toHaveCount(0);
  await expect(stage(page).getByTestId("countdown")).toHaveText("3");
});

test("coming back to a finished passage starts it fresh", async ({ page }) => {
  // Next.js keeps visited pages alive (hidden) and restores them on Back (ADR-6).
  await readToTheEnd(page);
  await endScreen(page).getByRole("button", { name: "New passage" }).click();
  await stepUntilUrl(page, /\/read\/(?!a-day-longer-than-a-year)/);
  await page.goBack();
  await stepUntilUrl(page, PASSAGE);
  await waitForReader(page);
  await expect(endScreen(page)).toHaveCount(0);
  await expect(stage(page)).toHaveAttribute("data-status", "idle"); // fresh: waiting for the reader
  await startReading(page);
  await page.clock.runFor(2100);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
});
