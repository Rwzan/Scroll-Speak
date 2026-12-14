import { expect, test, type Page } from "@playwright/test";
import { freezeClock, gotoReady, waitForReader } from "./fakes";

/**
 * The shared library (ADR-28), with /api/library and the report route mocked.
 * The e2e server has no database, so the passage itself is placed in this
 * browser's storage, where the reader falls back to when the database
 * doesn't have it.
 */

const ID = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const SHARED = {
  id: ID,
  topicId: "nature",
  source: "ai",
  title: "The bees that dance",
  subject: "Honeybee waggle dance",
  paragraphs: [
    "When a honeybee finds a field full of flowers, she flies home and dances for her sisters. The waggle dance is a small figure of eight on the wall of the hive. The angle of the dance shows the direction of the flowers compared with the Sun, and the length of the waggle shows how far away they are. Other bees follow the dancer closely, then fly straight to the food, sometimes several kilometres away.",
  ],
  vocabulary: [
    { term: "hive", definition: "the home where bees live", arabic: "خلية", partOfSpeech: "noun" },
    { term: "angle", definition: "the direction between two lines", arabic: "زاوية", partOfSpeech: "noun" },
    { term: "closely", definition: "with great attention", arabic: "عن قرب", partOfSpeech: "adverb" },
  ],
  comprehensionQuestion: {
    question: "What does the length of the waggle show?",
    options: ["How far away the flowers are", "How many bees are hungry", "The colour of the flowers", "The time of day"],
    answerIndex: 0,
    explanation: "The length of the waggle shows how far away the flowers are.",
  },
};

async function mockLibrary(page: Page) {
  const reports: unknown[] = [];
  await page.route("**/api/library", (route) =>
    route.fulfill({
      json: { passages: [{ id: ID, topicId: "nature", title: SHARED.title, subject: SHARED.subject, createdAt: "2026-12-14T10:00:00.000Z" }] },
    }),
  );
  await page.route(`**/api/passages/${ID}/report`, (route) => {
    reports.push(route.request().postDataJSON());
    return route.fulfill({ json: { counted: true, hidden: false } });
  });
  await page.addInitScript(
    ({ passage }) => {
      if (!localStorage.getItem("ss:passages")) {
        localStorage.setItem("ss:passages", JSON.stringify({ v: 1, passages: [{ ...passage, createdAt: "2026-12-14T10:00:00.000Z" }] }));
      }
    },
    { passage: SHARED },
  );
  return reports;
}

test.use({ reducedMotion: "reduce" }); // no intro over the library

test("passages from readers appear in their topic, open, and can be reported", async ({ page }) => {
  const reports = await mockLibrary(page);
  await gotoReady(page, "/");

  await expect(page.getByText(/32 passages · 1 from readers · 0 read/)).toBeVisible();
  const nature = page.getByRole("button", { name: /^Nature & Animals: .*Plus 1 from readers\.$/ });
  await expect(nature).toContainText("+1 from readers");
  await expect(page.getByRole("button", { name: /^Space: / })).not.toContainText("from readers");

  await nature.click();
  const sheet = page.getByRole("dialog", { name: "Nature & Animals" });
  await expect(sheet.getByRole("button", { name: /Anything in Nature & Animals\s*0 of 5 read/ })).toBeVisible();
  await sheet.getByRole("button", { name: /From readers \(AI-generated\)\s*0 of 1 read/ }).click();

  await expect(page).toHaveURL(`/read/${ID}`, { timeout: 15_000 });
  await expect(page.getByRole("heading", { name: "The bees that dance" })).toBeVisible();
  const stage = page.getByRole("region", { name: "Reading stage" });
  await expect(stage.getByText("AI-generated · from readers")).toBeVisible();

  await stage.getByRole("button", { name: "Report this passage" }).click();
  const dialog = page.getByRole("dialog", { name: "Report this passage" });
  await expect(dialog.getByRole("button", { name: "Send report" })).toBeDisabled();
  await dialog.getByRole("radio", { name: "Wrong or misleading facts" }).check();
  await dialog.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText(/Thanks for the report/)).toBeVisible();
  expect(reports).toEqual([{ reason: "facts" }]);

  // It moved on, and this browser won't be offered the passage again
  await expect(page).not.toHaveURL(`/read/${ID}`, { timeout: 15_000 });
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("ss:reported") ?? "[]"))).toEqual([ID]);
  await gotoReady(page, "/");
  await expect(page.getByText(/32 passages · 0 read/)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Nature & Animals: / })).not.toContainText("from readers");
});

test("curated passages have no report button", async ({ page }) => {
  await freezeClock(page);
  await page.goto("/read/a-day-longer-than-a-year");
  await waitForReader(page);
  await expect(page.getByRole("button", { name: "Report this passage" })).toHaveCount(0);
});

test("without a database the library looks as before", async ({ page }) => {
  await page.route("**/api/library", (route) => route.fulfill({ json: { passages: [] } }));
  await gotoReady(page, "/");
  await expect(page.getByText("8 topics · 32 passages · 0 read")).toBeVisible();
  await page.getByRole("button", { name: /^Space: / }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: /From readers/ })).toHaveCount(0);
});
