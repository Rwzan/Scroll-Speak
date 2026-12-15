import { expect, test } from "@playwright/test";
import { gotoReady } from "./fakes";

/** Phones: nothing scrolls sideways, and the links live in a bottom tab bar. */

test.use({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });

for (const path of ["/", "/generate", "/words"]) {
  test(`${path} fits a 360px screen`, async ({ page }) => {
    await gotoReady(page, path);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBe(0);
  });
}

test("the bottom tab bar shows the four links and the current page", async ({ page }) => {
  await gotoReady(page, "/");
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav).toHaveCount(1); // the header links are hidden on phones
  await expect(nav.getByRole("link")).toHaveText(["Library", "Write", "My words", "Progress"]);
  await expect(nav.getByRole("link", { name: "Library" })).toHaveAttribute("aria-current", "page");

  const box = (await nav.boundingBox())!;
  expect(box.y + box.height).toBeCloseTo(740, 0); // at the bottom of the screen

  await nav.getByRole("link", { name: "Write" }).click();
  await expect(page).toHaveURL("/generate", { timeout: 15_000 });
  await expect(nav.getByRole("link", { name: "Write" })).toHaveAttribute("aria-current", "page");
});
