import { expect, test } from "@playwright/test";
import { gotoReady } from "./fakes";

/** My words: the saved list and the flashcard review. */

test.use({ reducedMotion: "reduce" });

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const ago = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    localStorage.setItem(
      "ss:words",
      JSON.stringify({
        v: 1,
        words: [
          {
            term: "axis",
            definition: "the imaginary line an object spins around",
            arabic: "محور",
            passageId: "a-day-longer-than-a-year",
            source: "vocabulary",
            savedAt: ago(3),
            box: 1,
            dueAt: ago(2),
            reviews: 0,
          },
          { term: "lasts", passageId: "a-day-longer-than-a-year", source: "missed", savedAt: ago(1), box: 1, dueAt: ago(1), reviews: 0 },
          {
            term: "trap",
            definition: "to hold something so it cannot escape",
            arabic: "يحبس",
            passageId: "a-day-longer-than-a-year",
            source: "vocabulary",
            savedAt: ago(1),
            box: 3,
            dueAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
            reviews: 2,
          },
        ],
      }),
    );
  });
});

test("lists saved words and the number due, also in the header", async ({ page }) => {
  await gotoReady(page, "/words");
  await expect(page.getByRole("heading", { name: "My words", level: 1 })).toBeVisible();
  await expect(page.getByText("3 words · 2 ready to review")).toBeVisible();
  await expect(page.getByRole("link", { name: /My words.*2.*due/ })).toBeVisible();
  await expect(page.getByText("To practise")).toBeVisible();
  await expect(page.getByText("from “A day longer than a year”").first()).toBeVisible();
});

test("review: reveal, answer, and the schedule moves", async ({ page }) => {
  await gotoReady(page, "/words");
  await page.getByRole("button", { name: "Review 2" }).click();

  // Oldest due first
  await expect(page.getByText("CARD 1 OF 2")).toBeVisible();
  await expect(page.getByText("axis", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Knew it" })).toBeDisabled(); // reveal first
  await page.getByRole("button", { name: "Show the meaning" }).click();
  await expect(page.getByText("محور")).toBeVisible();
  await page.getByRole("button", { name: "Knew it" }).click();

  await expect(page.getByText("CARD 2 OF 2")).toBeVisible();
  await page.getByRole("button", { name: "Show the meaning" }).click();
  await expect(page.getByText("Saved while practising.")).toBeVisible();
  await page.getByRole("button", { name: "Not yet" }).click();

  await expect(page.getByRole("heading", { name: "Review done" })).toBeVisible();
  await expect(page.getByText("You knew 1 of 2.")).toBeVisible();
  await page.getByRole("button", { name: "Back to my words" }).click();

  // "axis" moved up a box (due tomorrow); "lasts" is due again now
  await expect(page.getByText("3 words · 1 ready to review")).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("ss:words") ?? "{}"));
  const axis = stored.words.find((w: { term: string }) => w.term === "axis");
  expect(axis).toMatchObject({ box: 2, reviews: 1 });
});

test("removing a word", async ({ page }) => {
  await gotoReady(page, "/words");
  await page.getByRole("button", { name: "Remove trap" }).click();
  await expect(page.getByText("2 words · 2 ready to review")).toBeVisible();
  await expect(page.getByText("يحبس")).toHaveCount(0);
});
