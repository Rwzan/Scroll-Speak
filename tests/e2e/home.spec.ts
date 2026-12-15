import { expect, test, type Page } from "@playwright/test";
import { freezeClock, gotoReady, progressPercent, stepUntilUrl, waitForReader } from "./fakes";

const PLANETS = ["a-day-longer-than-a-year", "the-planet-that-could-float"];

const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const passageId = (page: Page) => new URL(page.url()).pathname.replace("/read/", "");
const libraryHeading = (page: Page) => page.getByRole("heading", { name: "Contents", level: 2 });
/** A chapter of the contents (on desktop all are open). */
const chapter = (page: Page, name: string) => page.getByRole("region", { name, exact: true });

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

  test("a tap anywhere skips it", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("intro")).toHaveAttribute("data-ready", "");
    await page.mouse.click(300, 200);
    await expect(page.getByTestId("intro")).toHaveCount(0);
  });

  test("after the first visit, only the cover opens: short, and it ends by itself", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("intro")).toHaveAttribute("data-ready", "");
    await page.keyboard.press("Escape");
    await freezeClock(page);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-intro-seen", "");
    await expect(page.getByTestId("intro")).toBeVisible();
    await expect(page.getByTestId("intro").getByText("SCROLL").locator("visible=true")).toHaveCount(1); // the cover only, not the book
    await page.clock.runFor(1_400);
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
    await chapter(page, "Space").getByRole("button", { name: /^Planets/ }).click(); // nothing covers the page
    await expect(page).toHaveURL(/\/read\//);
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

  test("a first visit: how a session works, no empty scorecard, the contents", async ({ page }) => {
    await gotoReady(page, "/");
    const welcome = page.getByRole("region", { name: "Read a passage aloud, a few minutes a day" });
    await expect(welcome.getByText("A passage scrolls up at your pace.")).toBeVisible();
    await expect(welcome.locator("[lang=ar]")).toBeVisible();
    await expect(page.getByRole("heading", { name: "THIS WEEK" })).toHaveCount(0); // nothing to show yet
    await expect(page.getByRole("link", { name: /streak/ })).toHaveCount(0); // no "0-day streak"
    await expect(page.getByRole("button", { name: "Surprise me" })).toHaveCount(1);
    await expect(page.getByText("8 chapters · 32 passages", { exact: true })).toBeVisible();
    for (const name of ["Space", "Human Body", "History", "Psychology", "Nature & Animals", "Business & Money", "Language & Culture", "Technology"]) {
      await expect(chapter(page, name).getByText("4 passages").locator("visible=true")).toBeVisible();
    }
    // Subtopics only: the page stays the same size however many passages a topic holds.
    await expect(chapter(page, "Space").getByRole("list").getByRole("button")).toHaveText([/^Planets\s*2 passages/, /^Stars & galaxies\s*2 passages/]);
    await expect(chapter(page, "Space").getByText("A day longer than a year")).toHaveCount(0);
    await expect(page.getByText("الطلاقة ثمرةُ القراءة المتصلة والممارسة اليومية")).toBeVisible();
    await expect(page.getByText("Fluency is the fruit of steady reading and daily practice.")).toBeVisible();
  });

  test("a subtopic opens a passage from it; Next stays in it and doesn't repeat until all were read", async ({ page }) => {
    await gotoReady(page, "/");
    await chapter(page, "Space").getByRole("button", { name: /^Planets/ }).click();
    await expect(page).toHaveURL(/\/read\//);
    const first = passageId(page);
    expect(PLANETS).toContain(first);
    await expect(stage(page).getByText("Space · Planets")).toBeVisible();

    await stage(page).getByRole("button", { name: "Next passage" }).click();
    await expect(page).not.toHaveURL(`/read/${first}`);
    expect(PLANETS).toContain(passageId(page));

    // Both Planets passages read: a new cycle starts, without repeating the current one
    await stage(page).getByRole("button", { name: "Next passage" }).click();
    await expect(page).toHaveURL(`/read/${first}`);
  });

  test("a read passage is ticked, and the chapter counts it", async ({ page }) => {
    await page.addInitScript(() =>
      localStorage.setItem(
        "ss:history",
        JSON.stringify({ v: 1, inProgress: null, readings: [{ passageId: "looking-into-the-past", topicId: "space", completedAt: new Date().toISOString(), saidCount: 0, wordCount: 91 }] }),
      ),
    );
    await gotoReady(page, "/");
    await expect(chapter(page, "Space").getByText("1 of 4 read").locator("visible=true")).toBeVisible();
    await expect(chapter(page, "Space").getByRole("button", { name: /^Stars & galaxies\s*1 of 2 read/ })).toBeVisible();
    await expect(page.getByRole("region", { name: "Ready for another passage?" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "THIS WEEK" })).toBeVisible();
  });

  test("Next unread in a chapter opens one of its passages", async ({ page }) => {
    await gotoReady(page, "/");
    await chapter(page, "History").getByRole("button", { name: "Next unread in History" }).click();
    await expect(page).toHaveURL(/\/read\//);
    await expect(stage(page).getByText(/^History ·/)).toBeVisible();
  });

  test("Surprise me opens a passage", async ({ page }) => {
    await gotoReady(page, "/");
    await page.getByRole("button", { name: "Surprise me" }).first().click();
    await expect(page).toHaveURL(/\/read\/[a-z0-9-]+$/);
    await expect(stage(page)).toBeVisible();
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
    await expect(card.getByRole("heading", { name: "Continue reading: A day longer than a year" })).toBeVisible();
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

test.describe("phones", () => {
  test.use({ reducedMotion: "reduce", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("chapters fold open, and the first ones are on the first screen", async ({ page }) => {
    await gotoReady(page, "/");
    const space = page.getByRole("button", { name: /^Space/ });
    await expect(space).toHaveAttribute("aria-expanded", "false");
    await expect(space).toBeInViewport();
    await expect(chapter(page, "Space").getByRole("button", { name: /^Planets/ })).toBeHidden();
    await space.click();
    await expect(space).toHaveAttribute("aria-expanded", "true");
    await chapter(page, "Space").getByRole("button", { name: /^Planets/ }).click();
    await expect(page).toHaveURL(/\/read\//);
    expect(PLANETS).toContain(passageId(page));
  });
});
