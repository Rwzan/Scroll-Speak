import { expect, test, type Page } from "@playwright/test";

/**
 * Production smoke test (Phase 9), signed out, on desktop and a phone. Run
 * after each deploy. Signing in is checked by hand: Google sign-in can't be
 * automated without a real account.
 */

test.use({ reducedMotion: "reduce" }); // no opening animation

async function fitsTheScreen(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBe(0);
}

test("the library: topics, a passage, and back", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2, name: "The library", exact: true })).toBeVisible();
  await expect(page.getByText(/8 topics · \d+ passages/)).toBeVisible();
  await fitsTheScreen(page);

  await page.goto("/read/a-day-longer-than-a-year");
  await expect(page.getByRole("heading", { name: "A day longer than a year" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Reading stage" }).getByRole("button", { name: "Play" })).toBeVisible();
  expect(errors).toEqual([]);
});

for (const [path, heading] of [
  ["/generate", "Write a new passage"],
  ["/words", "My words"],
  ["/account", "Your progress"],
  ["/signin", "Sign in"],
  ["/privacy", /Privacy/],
] as const) {
  test(`${path} opens and fits`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await fitsTheScreen(page);
  });
}

test("an unknown passage shows the not-found page", async ({ page }) => {
  await page.goto("/read/no-such-passage");
  await expect(page.getByText("This page could not be found.")).toBeVisible();
});

test("the APIs answer: accounts on, quota, shared library", async ({ request }) => {
  const me = await (await request.get("/api/me")).json();
  expect(me).toEqual({ enabled: true, user: null });

  const quota = await request.get("/api/passages/quota");
  expect(quota.ok()).toBe(true);
  const q = await quota.json();
  expect(q.limit).toBeGreaterThan(0);
  expect(q.remaining).toBeGreaterThanOrEqual(0);

  const library = await request.get("/api/library");
  expect(library.ok()).toBe(true);
  expect(Array.isArray((await library.json()).passages)).toBe(true);

  const report = await request.post("/api/passages/00000000-0000-4000-8000-000000000000/report", { data: { reason: "other" } });
  expect(report.status()).toBe(404);
});

test("Sign in offers Google and can be skipped", async ({ page }) => {
  await page.goto("/signin?next=%2Fwords");
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await page.getByRole("link", { name: "Continue without an account" }).click();
  await expect(page).toHaveURL(/\/words$/);
});
