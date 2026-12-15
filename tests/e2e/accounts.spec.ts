import { expect, test, type Page } from "@playwright/test";
import { freezeClock, gotoReady, installFakes, waitForReader } from "./fakes";

/**
 * Optional accounts (ADR-29) and syncing (ADR-30) in the browser, with the
 * account API mocked: the e2e server has no database, so accounts are off
 * there unless a test says otherwise.
 */

const ALICE = { id: "user-alice", name: "Alice Reader", email: "alice@example.com", image: null };

async function mockAccount(page: Page, user: typeof ALICE | null) {
  const pushes: unknown[] = [];
  let deleted = false;
  await page.route("**/api/me", (route) => {
    if (route.request().method() === "DELETE") {
      deleted = true;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: { enabled: true, user: deleted ? null : user } });
  });
  // The server merges this browser's copy with another device's reading, and sends the result back.
  await page.route("**/api/me/data", (route) => {
    const sent = route.request().postDataJSON();
    pushes.push(sent);
    const fromLaptop = {
      passageId: "the-planet-that-could-float",
      topicId: "space",
      completedAt: new Date().toISOString(),
      saidCount: 0,
      wordCount: 95,
    };
    const readings = [...sent.history.readings.filter((r: { passageId: string }) => r.passageId !== fromLaptop.passageId), fromLaptop];
    return route.fulfill({ json: { history: { ...sent.history, readings }, words: sent.words } });
  });
  await page.route("**/api/auth/sign-out", (route) => route.fulfill({ json: { success: true } }));
  return { pushes };
}

test.use({ reducedMotion: "reduce" }); // no intro over the page

test("with accounts off (no database), nothing about accounts appears", async ({ page }) => {
  await gotoReady(page, "/");
  await expect(page.getByRole("link", { name: "Sign in" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Account:/ })).toHaveCount(0);
});

test("signed out: Sign in leads to the sign-in page, which can be skipped", async ({ page }) => {
  await mockAccount(page, null);
  await gotoReady(page, "/words");
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveURL("/signin?next=%2Fwords");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await expect(page.getByText("What you read before signing in comes with you.")).toBeVisible();
  await page.getByRole("link", { name: "Continue without an account" }).click();
  await expect(page).toHaveURL("/words");
});

test("the sign-in page never sends you to another site afterwards", async ({ page }) => {
  await mockAccount(page, null);
  await gotoReady(page, "/signin?next=//evil.example");
  await expect(page.getByRole("link", { name: "Continue without an account" })).toHaveAttribute("href", "/");
});

test("signed out: the end screen offers to keep progress, once per session", async ({ page }) => {
  await mockAccount(page, null);
  await installFakes(page, { recognition: false });
  await freezeClock(page);
  await page.goto("/read/a-day-longer-than-a-year");
  await waitForReader(page);
  await page.getByRole("region", { name: "Reading stage" }).getByRole("button", { name: "Play" }).click();
  await page.clock.runFor(60_000);
  const nudge = page.getByRole("complementary", { name: "Keep your progress" });
  await expect(nudge).toBeVisible();
  await expect(nudge.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/signin?next=%2Fread%2Fa-day-longer-than-a-year");
  await nudge.getByRole("button", { name: "Not now" }).click();
  await expect(nudge).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("ss:nudge-dismissed"))).toBe("1");
});

test("signed in: syncing brings another device's reading in, and sign-out clears this browser", async ({ page }) => {
  const { pushes } = await mockAccount(page, ALICE);
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    const now = new Date().toISOString();
    localStorage.setItem(
      "ss:history",
      JSON.stringify({ v: 1, inProgress: null, readings: [{ passageId: "a-day-longer-than-a-year", topicId: "space", completedAt: now, saidCount: 0, wordCount: 90 }] }),
    );
  });
  await gotoReady(page, "/");

  // This browser's reading went up; the laptop's came back: 2 read, and a streak
  await expect(page.getByText("8 chapters · 32 passages · 2 read")).toBeVisible();
  await expect(page.getByRole("link", { name: "1-day streak (your progress)" })).toBeVisible();
  expect(pushes.length).toBeGreaterThanOrEqual(1);
  expect((pushes[0] as { history: { readings: unknown[] } }).history.readings).toHaveLength(1);

  // The menu: who, and sign out
  await page.getByRole("button", { name: "Account: Alice Reader" }).click();
  await expect(page.getByRole("menu").getByText("alice@example.com")).toBeVisible();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("ss:history") ?? "{}").readings?.length)).toBe(0);
});

test("signed in: deleting the account (on Progress) asks first, then deletes", async ({ page }) => {
  await mockAccount(page, ALICE);
  await gotoReady(page, "/");
  await page.getByRole("button", { name: "Account: Alice Reader" }).click();
  await page.getByRole("menuitem", { name: "Progress & account" }).click();
  await expect(page).toHaveURL("/account");
  const account = page.getByRole("region", { name: "Account" });
  await expect(account.getByText("alice@example.com")).toBeVisible();

  await account.getByRole("button", { name: "Delete my account…" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete your account?" });
  await dialog.getByRole("button", { name: "Keep my account" }).click();
  await expect(dialog).toHaveCount(0);

  await account.getByRole("button", { name: "Delete my account…" }).click();
  await page.getByRole("dialog", { name: "Delete your account?" }).getByRole("button", { name: "Delete for good" }).click();
  await expect(page.getByText("Your account and its data were deleted.")).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
});

test.describe("phones", () => {
  test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });

  test("the header fits with the account button", async ({ page }) => {
    await mockAccount(page, ALICE);
    await gotoReady(page, "/");
    await expect(page.getByRole("button", { name: "Account: Alice Reader" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  });
});
