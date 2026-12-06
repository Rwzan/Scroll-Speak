import { expect, test, type Page } from "@playwright/test";
import { installFakes, freezeClock } from "./fakes";

/** The "Well read" screen after the last line, with fake speech and a fake clock. */

const PASSAGE = "/read/a-day-longer-than-a-year";
const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const endScreen = (page: Page) => page.getByRole("region", { name: "Well read" });

async function readToTheEnd(page: Page, beforeEnd?: () => Promise<void>) {
  await installFakes(page, { recognition: true });
  await freezeClock(page);
  await page.goto(PASSAGE);
  await expect(page.getByTestId("progress")).toHaveAttribute("style", /width/);
  await page.clock.runFor(2100); // countdown
  await beforeEnd?.();
  await page.clock.runFor(60_000); // the whole passage, and the 0.9 s pause after it
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
  await expect(endScreen(page)).toBeVisible();
}

test("shows the vocabulary with Arabic, and speaks a word", async ({ page }) => {
  await readToTheEnd(page);
  await expect(endScreen(page).getByRole("button", { name: "New passage" })).toBeFocused();
  await expect(endScreen(page).getByText("Here are three useful words from the paragraph.")).toBeVisible();

  const cards = endScreen(page).getByRole("button", { name: /^Hear / });
  await expect(cards).toHaveCount(3);
  await expect(endScreen(page).getByText("axis", { exact: true })).toBeVisible();
  await expect(endScreen(page).getByText("محور")).toBeVisible();
  await expect(endScreen(page).getByText("the imaginary line an object spins around")).toBeVisible();

  await endScreen(page).getByRole("button", { name: "Hear axis" }).click();
  const spoken = await page.evaluate(() => window.__speech.spoken.at(-1));
  expect(spoken?.text).toBe("axis");
  expect(spoken?.rate).toBeCloseTo(0.8);
});

test("reports the words said with Check me", async ({ page }) => {
  await readToTheEnd(page, async () => {
    await page.getByRole("button", { name: "Check me" }).click();
    await page.evaluate(() => window.__say(0, "on venus a single day", true));
  });
  await expect(endScreen(page).getByText(/^You said 5 of \d+ words clearly\. Here are three words/)).toBeVisible();
});

test("Space does nothing on the end screen; Read it again restarts", async ({ page }) => {
  await readToTheEnd(page);
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press("Space");
  await expect(stage(page)).toHaveAttribute("data-status", "ended");
  await expect(endScreen(page)).toBeVisible();

  await endScreen(page).getByRole("button", { name: "Read it again" }).click();
  await expect(endScreen(page)).toHaveCount(0);
  await expect(page.getByTestId("countdown")).toHaveText("3");
});

test("coming back to a finished passage starts it fresh", async ({ page }) => {
  // Next.js keeps visited pages alive (hidden) and restores them on Back.
  await readToTheEnd(page);
  await endScreen(page).getByRole("button", { name: "New passage" }).click();
  await expect(page).not.toHaveURL(PASSAGE);
  await page.goBack();
  await expect(page).toHaveURL(PASSAGE);
  await expect(endScreen(page)).toHaveCount(0);
  // Scoped to the visible stage: the other reader page is still in the DOM, hidden.
  await expect(stage(page).getByTestId("countdown")).toHaveText("3");
  await expect(stage(page)).toHaveAttribute("data-status", "countdown");
  await page.clock.runFor(2100);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
});

test("New passage and Back to the library", async ({ page }) => {
  await readToTheEnd(page);
  await endScreen(page).getByRole("button", { name: "New passage" }).click();
  await expect(page).not.toHaveURL(PASSAGE);
  await expect(page).toHaveURL(/\/read\//);

  await page.goto(PASSAGE);
  await expect(page.getByTestId("progress")).toHaveAttribute("style", /width/);
  await page.clock.runFor(2100 + 60_000 + 900);
  await endScreen(page).getByRole("button", { name: "Back to the library" }).click();
  await expect(page).toHaveURL("/");
});
