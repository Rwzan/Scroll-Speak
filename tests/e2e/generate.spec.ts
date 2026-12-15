import { expect, test, type Locator, type Page } from "@playwright/test";
import { freezeClock, installFakes, startReading, stepUntilUrl, waitForReader } from "./fakes";

/**
 * Phase 6: the generate page with the API mocked (page.route), so no request
 * reaches Gemini. Generate → read → answer the question → explanation; the
 * error and limit paths fall back to curated passages; history survives a reload.
 */

const ID = "3f2a8c1e-1b2c-4d5e-8f90-123456789abc";
const RESET = "2026-12-08T21:00:00.000Z";

const PASSAGE = {
  id: ID,
  topicId: "nature",
  source: "ai",
  title: "Picnics under the blossoms",
  subject: "Hanami, cherry blossom viewing in Japan",
  paragraphs: [
    "In Japan, people gather each spring to admire the cherry blossoms in a custom called hanami. Families and friends spread blankets beneath the trees in parks and share picnics while the pale pink flowers drift down around them. The blossoms last only about a week, so weather reports announce when they will bloom in each city. Many people say the short life of the flowers is a gentle reminder to enjoy each moment, because beautiful things rarely stay for long.",
  ],
  vocabulary: [
    { term: "admire", definition: "to look at something and enjoy it", arabic: "يُعجَب بـ", partOfSpeech: "verb" },
    { term: "drift", definition: "to move slowly through the air or water", arabic: "يتهادى", partOfSpeech: "verb" },
    { term: "reminder", definition: "something that makes you remember", arabic: "تذكير", partOfSpeech: "noun" },
  ],
  comprehensionQuestion: {
    question: "Why do weather reports announce when the blossoms will bloom?",
    options: [
      "Because picnics are not allowed in winter",
      "Because the blossoms last only about a week",
      "Because the trees grow only in one city",
      "Because the flowers change colour every day",
    ],
    answerIndex: 1,
    explanation: "The passage says the blossoms last only about a week, so people need to know when to go.",
  },
};

const quotaHeaders = (remaining: number) => ({
  "x-quota-limit": "10",
  "x-quota-remaining": String(remaining),
  "x-quota-reset": RESET,
});

async function mockApi(
  page: Page,
  { remaining = 7, generate }: { remaining?: number; generate?: { status: number; body: unknown } } = {},
) {
  const requests: unknown[] = [];
  await page.route("**/api/passages/quota", (route) =>
    route.fulfill({ json: { remaining, limit: 10, resetAt: RESET }, headers: quotaHeaders(remaining) }),
  );
  await page.route("**/api/passages/generate", (route) => {
    requests.push(route.request().postDataJSON());
    const { status, body } = generate ?? { status: 200, body: PASSAGE };
    return route.fulfill({ status, json: body, headers: quotaHeaders(status === 200 ? remaining - 1 : remaining) });
  });
  return requests;
}

/** Steps the frozen clock until `locator` is visible (streamed content is revealed on timers). */
async function stepUntilVisible(page: Page, locator: Locator) {
  for (let i = 0; i < 300 && !(await locator.isVisible()); i++) {
    await page.clock.runFor(16);
    await page.waitForTimeout(10);
  }
  await expect(locator).toBeVisible();
}

async function openGenerate(page: Page, path = "/generate") {
  await freezeClock(page);
  await page.goto(path);
  await stepUntilVisible(page, page.getByRole("button", { name: "Write my passage" }).or(page.getByRole("heading", { name: /That’s all the new passages/ })));
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "");
}

const endScreen = (page: Page) => page.getByRole("region", { name: "Well read" });

test("generate → read → answer the question → see the explanation; it all survives a reload", async ({ page }) => {
  await installFakes(page, { recognition: false });
  const requests = await mockApi(page);
  await openGenerate(page, "/generate?topic=nature");

  // The counter fills in when /quota answers (the clock is frozen, so step it)
  await stepUntilVisible(page, page.getByText(/7\s+of 10 new passages left today/));
  await expect(page.getByRole("radio", { name: "Nature" })).toBeChecked(); // from ?topic=
  await page.getByLabel(/What about/).fill("Cherry blossoms in Japan");
  await page.getByRole("radio", { name: /Short/ }).check({ force: true });
  await page.getByRole("button", { name: "Write my passage" }).click();
  await stepUntilUrl(page, `/read/${ID}`);
  expect(requests).toEqual([{ topicId: "nature", subject: "Cherry blossoms in Japan", length: "short" }]);

  await waitForReader(page);
  await expect(page.getByRole("heading", { name: "Picnics under the blossoms" })).toBeVisible();
  await expect(page.getByText(/^AI-generated/)).toBeVisible();

  await startReading(page);
  await page.clock.runFor(2100 + 60_000);
  await expect(endScreen(page)).toBeVisible();
  const check = endScreen(page).getByRole("region", { name: "Check your understanding" });
  await expect(check.getByText("Why do weather reports announce when the blossoms will bloom?")).toBeVisible();
  await check.getByRole("button", { name: /picnics are not allowed/ }).click();
  await expect(check.getByText("Not quite.")).toBeVisible();
  await expect(check.getByText(/The answer is “Because the blossoms last only about a week”/)).toBeVisible();
  await expect(check.getByText(PASSAGE.comprehensionQuestion.explanation)).toBeVisible();
  // The first answer counts: the other options lock
  await expect(check.getByRole("button", { name: /last only about a week/ })).toHaveAttribute("aria-disabled", "true");
  await expect(check.getByRole("button", { name: /picnics are not allowed/ })).toHaveAttribute("aria-pressed", "true");
  await expect(endScreen(page).getByRole("link", { name: "Write another" })).toHaveAttribute("href", "/generate?topic=nature");
  await expect(endScreen(page).getByText(/AI-generated: facts and translations can be wrong/)).toBeVisible();

  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("ss:history") ?? "{}"));
  expect(history.readings).toEqual([expect.objectContaining({ passageId: ID, topicId: "nature", quizCorrect: false })]);

  // A reload opens the same passage (kept in this browser), not a new generation
  await page.reload();
  await waitForReader(page);
  await expect(page.getByRole("heading", { name: "Picnics under the blossoms" })).toBeVisible();
  expect(requests).toHaveLength(1);

  // …and it is listed under "Your passages", marked as read
  await openGenerate(page);
  const mine = page.getByRole("region", { name: "Your passages" });
  await expect(mine.getByRole("link", { name: /Picnics under the blossoms.*Read/ })).toBeVisible();
});

test("a curated passage's question: the right answer is confirmed and scored", async ({ page }) => {
  await installFakes(page, { recognition: false });
  await freezeClock(page);
  await page.goto("/read/a-day-longer-than-a-year");
  await waitForReader(page);
  await startReading(page);
  await page.clock.runFor(2100 + 60_000);
  const check = endScreen(page).getByRole("region", { name: "Check your understanding" });
  await check.getByRole("button", { name: /faster than it spins once/ }).click();
  await expect(check.getByText("Correct.")).toBeVisible();
  await expect(check.getByText(/243 Earth days/)).toBeVisible();
  await expect(endScreen(page).getByRole("link", { name: "Write another" })).toHaveCount(0);
  const history = await page.evaluate(() => JSON.parse(localStorage.getItem("ss:history") ?? "{}"));
  expect(history.readings[0].quizCorrect).toBe(true);
});

test("a failed generation offers a curated passage instead", async ({ page }) => {
  await mockApi(page, { generate: { status: 502, body: { error: "generation_failed" } } });
  await openGenerate(page, "/generate?topic=space");
  await page.getByRole("button", { name: "Write my passage" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "couldn’t finish" });
  await stepUntilVisible(page, alert);
  await expect(alert).toContainText("didn’t count against your passages");
  await stepUntilVisible(page, page.getByText(/7\s+of 10 new passages left today/)); // refunded

  await alert.getByRole("button", { name: "Read a library passage" }).click();
  await stepUntilUrl(page, /\/read\/[a-z0-9-]+$/);
  await waitForReader(page);
  // (the form page stays alive, hidden, after navigation: ADR-6)
  const stage = page.getByRole("region", { name: "Reading stage" });
  await expect(stage.getByText("Space", { exact: true })).toBeVisible();
  await expect(stage.getByText(/^AI-generated/)).toHaveCount(0);
});

test("with no passages left today, the limit card replaces the form", async ({ page }) => {
  await mockApi(page, { remaining: 0 });
  await openGenerate(page, "/generate?topic=history");
  await stepUntilVisible(page, page.getByRole("heading", { name: "That’s all the new passages for today" }));
  await expect(page.getByRole("button", { name: "Write my passage" })).toHaveCount(0);
  await page.getByRole("button", { name: "Read a library passage" }).click();
  await stepUntilUrl(page, /\/read\/[a-z0-9-]+$/);
  await waitForReader(page);
  await expect(page.getByRole("region", { name: "Reading stage" }).getByText("History", { exact: true })).toBeVisible();
});

test("reaching the limit while on the page (429) shows the limit card", async ({ page }) => {
  await mockApi(page, { remaining: 1, generate: { status: 429, body: { error: "daily_limit", resetAt: RESET } } });
  await openGenerate(page, "/generate?topic=space");
  await stepUntilVisible(page, page.getByText("Your last new passage for today")); // the last one is said plainly
  await page.getByRole("button", { name: "Write my passage" }).click();
  await stepUntilVisible(page, page.getByRole("heading", { name: /That’s all the new passages/ }));
});

test("a generated passage that is not in this browser explains why", async ({ page }) => {
  await freezeClock(page);
  await page.goto("/read/9b1d7e2a-0c3f-4a5b-8c6d-0e1f2a3b4c5d");
  await stepUntilVisible(page, page.getByRole("heading", { name: "Passage not found" }));
  await expect(page.getByRole("link", { name: "Write a passage" })).toBeVisible();
});

test("the header and the home page lead to the generate page", async ({ page }) => {
  await mockApi(page);
  await page.goto("/");
  await expect(page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Write" })).toHaveAttribute("href", "/generate");
  await expect(page.getByRole("link", { name: /Write a new passage/ })).toHaveAttribute("href", "/generate");
});

test.describe("streamed answers (Phase 8)", () => {
  const ndjson = (...events: unknown[]) => events.map((e) => JSON.stringify(e)).join("\n") + "\n";

  async function mockStream(page: Page, body: string) {
    const accepts: (string | undefined)[] = [];
    await page.route("**/api/passages/quota", (route) =>
      route.fulfill({ json: { remaining: 7, limit: 10, resetAt: RESET }, headers: quotaHeaders(7) }),
    );
    await page.route("**/api/passages/generate", (route) => {
      accepts.push(route.request().headers()["accept"]);
      return route.fulfill({ status: 200, body, headers: { ...quotaHeaders(6), "content-type": "application/x-ndjson; charset=utf-8" } });
    });
    return accepts;
  }

  test("the passage at the end of the stream opens", async ({ page }) => {
    await installFakes(page, { recognition: false });
    const accepts = await mockStream(
      page,
      ndjson(
        { type: "preview", title: PASSAGE.title },
        { type: "preview", title: PASSAGE.title, subject: PASSAGE.subject },
        { type: "passage", passage: PASSAGE, shared: true },
      ),
    );
    await openGenerate(page, "/generate?topic=nature");
    await page.getByRole("button", { name: "Write my passage" }).click();
    await stepUntilUrl(page, `/read/${ID}`);
    expect(accepts).toEqual(["application/x-ndjson"]);
    await waitForReader(page);
    await expect(page.getByRole("heading", { name: "Picnics under the blossoms" })).toBeVisible();
  });

  test("an error at the end of the stream is explained, and the refund shows", async ({ page }) => {
    await mockStream(page, ndjson({ type: "preview", title: "Half a passage" }, { type: "error", error: "generation_failed", remaining: 7 }));
    await openGenerate(page, "/generate?topic=nature");
    await page.getByRole("button", { name: "Write my passage" }).click();
    await stepUntilVisible(page, page.getByRole("alert").getByText(/The scribe couldn’t finish this passage/));
    await expect(page.getByText(/7\s+of 10 new passages left today/)).toBeVisible();
  });
});

test.describe("writing a passage (ADR-36)", () => {
  test.use({ reducedMotion: "reduce" }); // no opening book on the way back to the library
  /** Holds the generate request open (never answered), to look at the writing card. */
  async function holdGenerate(page: Page) {
    const requests: string[] = [];
    await page.route("**/api/passages/quota", (route) =>
      route.fulfill({ json: { remaining: 7, limit: 10, resetAt: RESET }, headers: quotaHeaders(7) }),
    );
    await page.route("**/api/passages/generate", (route) => {
      requests.push(route.request().postData() ?? "");
      // never fulfilled: the card stays up until Stop or leaving
    });
    return requests;
  }

  test("a topic must be chosen first; the page says the passage joins the library", async ({ page }) => {
    const requests = await holdGenerate(page);
    await openGenerate(page);
    await expect(page.getByText("Your passage joins the library for every reader.")).toBeVisible();
    await page.getByRole("button", { name: "Write my passage" }).click();
    await expect(page.getByText("Choose a topic first.")).toBeVisible();
    expect(requests).toHaveLength(0);
  });

  test("the writing card repeats the request and can be stopped", async ({ page }) => {
    const requests = await holdGenerate(page);
    await openGenerate(page, "/generate?topic=nature");
    await page.getByRole("button", { name: /Coffee houses in Damascus|Camels in the desert/ }).first().click();
    await page.getByRole("button", { name: "Write my passage" }).click();
    const card = page.getByRole("region", { name: "The scribe is writing your passage…" });
    await stepUntilVisible(page, card);
    await expect(card.getByText("Nature & Animals")).toBeVisible();
    await expect(card.getByText(/Camels in the desert/)).toBeVisible();
    await expect(card.getByText(/joins the library for every reader/)).toBeVisible();
    expect(requests).toHaveLength(1);

    await card.getByRole("button", { name: "Stop writing" }).click();
    await stepUntilVisible(page, page.getByRole("button", { name: "Write my passage" }));
  });

  test("leaving while it writes and coming back shows the form, not a frozen card", async ({ page }) => {
    await holdGenerate(page);
    await openGenerate(page, "/generate?topic=space");
    await page.getByRole("button", { name: "Write my passage" }).click();
    await stepUntilVisible(page, page.getByRole("heading", { name: "The scribe is writing your passage…" }));
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Library" }).click();
    await stepUntilUrl(page, "/");
    await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Write" }).click();
    await stepUntilUrl(page, "/generate");
    await stepUntilVisible(page, page.getByRole("button", { name: "Write my passage" }));
    await expect(page.getByRole("heading", { name: "The scribe is writing your passage…" })).toHaveCount(0);
  });

  test("Write another like this prefills the topic and what it was about", async ({ page }) => {
    await page.addInitScript((p) => {
      localStorage.setItem("ss:passages", JSON.stringify({ v: 1, passages: [{ ...p, createdAt: new Date().toISOString() }] }));
    }, PASSAGE);
    await mockApi(page);
    await openGenerate(page);
    await page.getByRole("link", { name: "Write another like “Picnics under the blossoms”" }).click();
    await stepUntilUrl(page, /\/generate\?topic=nature/);
    await expect(page.getByRole("radio", { name: "Nature & Animals" })).toBeChecked();
    await expect(page.getByLabel(/What about/)).toHaveValue(PASSAGE.subject);
  });
});
