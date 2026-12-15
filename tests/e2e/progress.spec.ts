import { expect, test } from "@playwright/test";
import { gotoReady } from "./fakes";

/** /account: progress from this browser's history, with or without an account (accounts are off here). */

test.use({ reducedMotion: "reduce" });

const at = (daysAgo: number, hour = 10) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

test("shows streaks, totals, topics and the history, newest first", async ({ page }) => {
  await page.addInitScript(
    ({ readings }) => localStorage.setItem("ss:history", JSON.stringify({ v: 1, inProgress: null, readings })),
    {
      readings: [
        { passageId: "a-day-longer-than-a-year", topicId: "space", completedAt: at(5), saidCount: 0, wordCount: 90 },
        { passageId: "a-day-longer-than-a-year", topicId: "space", completedAt: at(1), saidCount: 40, wordCount: 90, quizCorrect: true },
        { passageId: "the-planet-that-could-float", topicId: "space", completedAt: at(0, 9), saidCount: 0, wordCount: 95, quizCorrect: false },
        { passageId: "0b9c1b3e-0000-4000-8000-000000000000", topicId: "tech", completedAt: at(0, 8), saidCount: 0, wordCount: 80 },
      ],
    },
  );
  await gotoReady(page, "/account");

  await expect(page.getByRole("heading", { name: "Your progress" })).toBeVisible();
  await expect(page.getByText("Longest: 2 days")).toBeVisible();
  await expect(page.getByText("3 different")).toBeVisible();
  await expect(page.getByText("1 of 2, first try")).toBeVisible();
  await expect(page.getByRole("img", { name: "Reading days in the last 12 weeks: 3" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Space: 2 of 4 library passages read" })).toBeVisible();
  await expect(page.getByRole("region", { name: "By topic" }).getByText("+1 from readers")).toBeVisible();

  const history = page.getByRole("region", { name: "History" });
  await expect(history.getByRole("heading", { level: 3 })).toHaveText(["Today", "Yesterday", /^\w+day \d+ \w+$/]);
  await expect(history.getByRole("link", { name: "The planet that could float", exact: true })).toBeVisible();
  await expect(history.getByText("A passage written by AI")).toBeVisible();
  await expect(history.getByText("40 of 90 words said")).toBeVisible();
  await expect(history.getByText("Question right")).toBeVisible();
  await expect(history.getByText("Question missed")).toBeVisible();
  await history.getByRole("link", { name: "Read “A day longer than a year” again" }).first().click();
  await expect(page).toHaveURL("/read/a-day-longer-than-a-year");
});

test("an empty history points to the library; Progress in the menu leads here", async ({ page }) => {
  await gotoReady(page, "/");
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Progress" }).click();
  await expect(page).toHaveURL("/account");
  await expect(page.getByText("Nothing read yet.")).toBeVisible();
  await expect(page.getByText("–")).toBeVisible();
});

test.describe("phones", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test("Progress is a tab, and the page fits", async ({ page }) => {
    await gotoReady(page, "/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Progress" }).click();
    await expect(page).toHaveURL("/account");
    await expect(page.getByRole("heading", { name: "Your progress" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  });
});

for (const width of [640, 700, 768, 900, 1024]) {
  test(`the header fits at ${width}px, signed in`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("**/api/me", (route) =>
      route.fulfill({ json: { enabled: true, user: { id: "u", name: "Alice Reader", email: "a@example.com", image: null } } }),
    );
    await page.route("**/api/me/data", (route) => route.fulfill({ json: route.request().postDataJSON() }));
    await gotoReady(page, "/account");
    await expect(page.getByRole("button", { name: "Account: Alice Reader" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  });
}
