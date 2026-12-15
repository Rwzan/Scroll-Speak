import { expect, test, type Page } from "@playwright/test";
import { freezeClock, gotoReady, progressPercent, stepUntilUrl, waitForReader } from "./fakes";

const PLANETS = ["a-day-longer-than-a-year", "the-planet-that-could-float"];

const sheet = (page: Page) => page.getByRole("dialog");
const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const passageId = (page: Page) => new URL(page.url()).pathname.replace("/read/", "");
const libraryHeading = (page: Page) => page.getByRole("heading", { name: "The library", level: 2 });

test.describe("book intro", () => {
  test("plays on a page load and can be skipped", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("intro")).toBeVisible();
    await page.getByRole("button", { name: "Enter: skip the intro" }).click();
    await expect(page.getByTestId("intro")).toHaveCount(0);
    await expect(libraryHeading(page)).toBeVisible();
  });

  test("Enter skips it too", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("intro")).toHaveAttribute("data-ready", ""); // hydrated
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("intro")).toHaveCount(0);
  });

  test("ends by itself", async ({ page }) => {
    await freezeClock(page);
    await page.goto("/");
    await expect(page.getByTestId("intro")).toBeVisible();
    await page.clock.runFor(12_000); // ≈ 3.9 s + 11 flips × ≤ 0.2 s + 2.9 s + 1.1 s fade
    await expect(page.getByTestId("intro")).toHaveCount(0);
  });

  test("is not shown with reduced motion", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByTestId("intro")).toHaveCount(0);
    await page.getByRole("button", { name: /^Space Planets/ }).click(); // nothing covers the page
    await expect(sheet(page)).toBeVisible();
  });

  test("does not play again when coming back from a passage", async ({ page }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: "Enter: skip the intro" }).click();
    await page.getByRole("button", { name: "Surprise me" }).first().click();
    await expect(page).toHaveURL(/\/read\//);
    await stage(page).getByRole("link", { name: "Back to the library" }).click();
    await expect(page).toHaveURL("/");
    await expect(libraryHeading(page)).toBeVisible();
    await expect(page.getByTestId("intro")).toHaveCount(0);
  });
});

test.describe("library", () => {
  test.use({ reducedMotion: "reduce" }); // no intro in the way

  test("a first visit: welcome card, this week, the 8 topics and the counts", async ({ page }) => {
    await gotoReady(page, "/");
    await expect(page.getByRole("heading", { name: "Choose a subject, or let us surprise you" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "THIS WEEK" })).toBeVisible();
    await expect(page.getByText("Finish a passage to start a streak")).toBeVisible();
    await expect(page.getByRole("link", { name: "0-day streak (your progress)" })).toBeVisible();
    await expect(page.getByText("8 topics · 32 passages · 0 read")).toBeVisible();
    for (const name of ["Space", "Human Body", "History", "Psychology", "Nature & Animals", "Business & Money", "Language & Culture", "Technology"]) {
      await expect(page.getByRole("button", { name: new RegExp(`^${name.replace("&", "\\&")} .*Not started$`) })).toBeVisible();
    }
    await expect(page.getByText("الطلاقة ثمرةُ القراءة المتصلة والممارسة اليومية")).toBeVisible();
  });

  test("a topic opens its subtopics, which open a passage from that subtopic", async ({ page }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: /^Space Planets/ }).click();
    await expect(sheet(page)).toBeVisible();
    await expect(sheet(page).getByRole("heading", { name: "Space" })).toBeVisible();
    await expect(sheet(page).getByRole("button", { name: "Anything in Space 0 of 4 read" })).toBeFocused();
    await sheet(page).getByRole("button", { name: "Planets 0 of 2 read" }).click();

    await expect(page).toHaveURL(/\/read\//);
    expect(PLANETS).toContain(passageId(page));
    await expect(stage(page).getByText("Space · Planets")).toBeVisible();
  });

  test("the sheet closes with ×, Escape and a click outside", async ({ page }) => {
    await gotoReady(page, "/");
    const space = page.getByRole("button", { name: /^Space Planets/ });

    await space.click();
    await sheet(page).getByRole("button", { name: "Close" }).click();
    await expect(sheet(page)).toBeHidden();

    await space.click();
    await page.keyboard.press("Escape");
    await expect(sheet(page)).toBeHidden();

    await space.click();
    await page.mouse.click(5, 5); // the backdrop
    await expect(sheet(page)).toBeHidden();

    await space.click();
    await sheet(page).getByRole("heading", { name: "Space" }).click(); // inside the panel: stays open
    await expect(sheet(page)).toBeVisible();
  });

  test("Surprise me opens a passage", async ({ page }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: "Surprise me" }).first().click();
    await expect(page).toHaveURL(/\/read\/[a-z0-9-]+$/);
    await expect(stage(page)).toBeVisible();
  });

  test("Next stays in the chosen subtopic and does not repeat until all were read", async ({ page }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: /^Space Planets/ }).click();
    await sheet(page).getByRole("button", { name: "Planets 0 of 2 read" }).click();
    await expect(page).toHaveURL(/\/read\//);
    const first = passageId(page);

    await stage(page).getByRole("button", { name: "Next passage" }).click();
    await expect(page).not.toHaveURL(`/read/${first}`);
    const second = passageId(page);
    expect(PLANETS).toContain(second);
    expect(second).not.toBe(first);

    // Both planets passages read: a new cycle starts, without repeating the current one
    await stage(page).getByRole("button", { name: "Next passage" }).click();
    await expect(page).toHaveURL(`/read/${first}`);
  });

  test("a passage opened from a link continues in its whole topic", async ({ page }) => {
    await gotoReady(page, "/read/a-day-longer-than-a-year");
    const seen = new Set(["a-day-longer-than-a-year"]);
    for (let i = 0; i < 3; i++) {
      const before = passageId(page);
      await stage(page).getByRole("button", { name: "Next passage" }).click();
      await expect(page).not.toHaveURL(`/read/${before}`);
      seen.add(passageId(page));
      // Scoped to the visible stage: Next.js keeps earlier reader pages in the DOM, hidden.
      await expect(stage(page).getByText(/^Space ·/)).toBeVisible();
    }
    expect(seen.size).toBe(4); // all four Space passages, no repeats
  });

  test("Continue reading resumes where the reader left off", async ({ page }) => {
    await page.addInitScript(() => {
      if (sessionStorage.getItem("seeded")) return;
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem(
        "ss:history",
        JSON.stringify({
          v: 1,
          readings: [],
          inProgress: { passageId: "a-day-longer-than-a-year", progress: 0.58, updatedAt: new Date().toISOString() },
        }),
      );
    });
    await freezeClock(page);
    await page.goto("/");
    const card = page.getByRole("region", { name: "A day longer than a year" });
    await expect(card.getByText("CONTINUE READING")).toBeVisible();
    await expect(card.getByText("58%")).toBeVisible();

    await card.getByRole("button", { name: "Resume" }).click();
    await stepUntilUrl(page, "/read/a-day-longer-than-a-year");
    await waitForReader(page);
    expect(await progressPercent(page)).toBe(58);
    await expect(stage(page)).toHaveAttribute("data-status", "idle"); // reduced motion: waits for Play
  });

  test("leaving a passage half-read offers it under Continue reading", async ({ page }) => {
    await freezeClock(page);
    await page.goto("/read/the-planet-that-could-float");
    await waitForReader(page);
    await page.getByRole("slider", { name: "Reading progress" }).focus();
    for (let i = 0; i < 8; i++) await page.keyboard.press("ArrowRight"); // 40%
    await stage(page).getByRole("link", { name: "Back to the library" }).click();
    await stepUntilUrl(page, "/");
    const card = page.getByRole("region", { name: "The planet that could float" });
    await expect(card.getByText("40%")).toBeVisible();
  });
});
