import { expect, test, type Page } from "@playwright/test";

/**
 * Speech in the reader, with fake Web Speech APIs: headless Chromium cannot
 * really speak or listen. The fakes record what the app asks for and let the
 * test play back recognition results and errors. Real voices and microphones
 * still need the manual check (README steps 5–8) in Chrome or Edge.
 */

type FakeOptions = { recognition: boolean };

declare global {
  interface Window {
    __speech: { spoken: { text: string; rate: number; lang: string }[]; cancelled: number };
    __finishSpeech: () => void;
    __say: (resultIndex: number, transcript: string, isFinal: boolean) => void;
    __failRecognition: (error: string) => void;
    __recognition: () => { started: boolean; aborted: boolean } | null;
  }
}

async function installFakes(page: Page, { recognition }: FakeOptions) {
  await page.addInitScript(
    ({ recognition }) => {
      let current: SpeechSynthesisUtterance | null = null;
      window.__speech = { spoken: [], cancelled: 0 };
      const end = (u: SpeechSynthesisUtterance | null) => u?.onend?.(new Event("end") as SpeechSynthesisEvent);
      Object.defineProperty(window, "speechSynthesis", {
        configurable: true,
        value: {
          speak(u: SpeechSynthesisUtterance) {
            window.__speech.spoken.push({ text: u.text, rate: u.rate, lang: u.lang });
            current = u;
          },
          cancel() {
            window.__speech.cancelled++;
            const u = current;
            current = null;
            end(u); // browsers fire end/error for a cancelled utterance
          },
          getVoices: () => [],
          addEventListener() {},
          removeEventListener() {},
        },
      });
      window.__finishSpeech = () => {
        const u = current;
        current = null;
        end(u);
      };

      type Fake = {
        started: boolean;
        aborted: boolean;
        onresult: ((e: unknown) => void) | null;
        onerror: ((e: unknown) => void) | null;
        onend: (() => void) | null;
      };
      let active: Fake | null = null;
      const setActive = (rec: Fake) => {
        active = rec;
      };
      class FakeRecognition implements Fake {
        started = false;
        aborted = false;
        onresult: Fake["onresult"] = null;
        onerror: Fake["onerror"] = null;
        onend: Fake["onend"] = null;
        lang = "";
        continuous = false;
        interimResults = false;
        start() {
          this.started = true;
          setActive(this);
        }
        stop() {
          this.started = false;
          this.onend?.();
        }
        abort() {
          this.started = false;
          this.aborted = true;
        }
      }
      const value = recognition ? FakeRecognition : undefined;
      Object.defineProperty(window, "SpeechRecognition", { configurable: true, value });
      Object.defineProperty(window, "webkitSpeechRecognition", { configurable: true, value });
      window.__recognition = () => active;
      window.__say = (resultIndex, transcript, isFinal) => {
        const results = Array.from({ length: resultIndex + 1 }, (_, i) =>
          Object.assign([{ transcript: i === resultIndex ? transcript : "", confidence: 1 }], {
            isFinal: i === resultIndex ? isFinal : true,
          }),
        );
        active?.onresult?.({ resultIndex, results });
      };
      window.__failRecognition = (error) => active?.onerror?.({ error, message: "" });
    },
    { recognition },
  );
}

const stage = (page: Page) => page.getByRole("region", { name: "Reading stage" });
const listen = (page: Page) => page.getByRole("button", { name: "Listen" });
const checkMe = (page: Page) => page.getByRole("button", { name: "Check me" });
const said = (page: Page) => page.locator("[data-i][data-said]");

async function openPlaying(page: Page, fakes: FakeOptions = { recognition: true }) {
  await installFakes(page, fakes);
  await page.clock.install();
  await page.goto("/read/a-day-longer-than-a-year");
  await expect(page.getByTestId("progress")).toHaveAttribute("style", /width/);
  await page.clock.runFor(2100);
  await expect(stage(page)).toHaveAttribute("data-status", "playing");
}

const lastSpoken = (page: Page) => page.evaluate(() => window.__speech.spoken.at(-1));

test("tapping a word pauses and speaks it slowly", async ({ page }) => {
  await openPlaying(page);
  // force: the word is scrolling, so it never becomes "stable" for Playwright's
  // actionability check. It is still a real mouse click at the word.
  await page.locator('[data-i="1"]').click({ force: true }); // "Venus,"
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  const spoken = await lastSpoken(page);
  expect(spoken).toMatchObject({ text: "Venus", lang: "en-US" });
  expect(spoken?.rate).toBeCloseTo(0.8); // stored as a 32-bit float by the browser
});

test("Listen reads the passage, and stops on a second press or at the end", async ({ page }) => {
  await openPlaying(page);

  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "true");
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  const spoken = await lastSpoken(page);
  expect(spoken?.rate).toBeCloseTo(0.95);
  expect(spoken?.text).toMatch(/^On Venus, a single day lasts longer than a whole year\.[\s\S]*hot enough to melt lead\.$/);

  // Finishes on its own
  await page.evaluate(() => window.__finishSpeech());
  await expect(listen(page)).toHaveAttribute("aria-pressed", "false");

  // Second press stops it
  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "true");
  const before = await page.evaluate(() => window.__speech.cancelled);
  await listen(page).click();
  await expect(listen(page)).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.__speech.cancelled)).toBeGreaterThan(before);
});

test("Check me underlines spoken words, and restart clears them", async ({ page }) => {
  await openPlaying(page);

  await checkMe(page).click();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Listening… read out loud.")).toBeVisible();

  // Interim result: the last word is held back until it is final
  await page.evaluate(() => window.__say(0, "on venus a single", false));
  await expect(said(page)).toHaveCount(3);
  await page.evaluate(() => window.__say(0, "on venus a single day", true));
  await expect(said(page)).toHaveCount(5);
  await expect(page.locator('[data-i="4"]')).toHaveAttribute("data-said", "");

  // Restart (R) clears the marks but keeps listening
  await page.locator("body").press("r");
  await expect(said(page)).toHaveCount(0);
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => window.__say(0, "on venus", true));
  await expect(said(page)).toHaveCount(2);

  // Pressing again stops recognition
  await checkMe(page).click();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");
  expect(await page.evaluate(() => window.__recognition()?.aborted)).toBe(true);
});

test("a blocked microphone shows a message and switches Check me off", async ({ page }) => {
  await openPlaying(page);
  await checkMe(page).click();
  await page.evaluate(() => window.__failRecognition("not-allowed"));
  await expect(page.getByText("The microphone is blocked on this page.")).toBeVisible();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");
});

test("without speech recognition, Check me explains and the reader keeps working", async ({ page }) => {
  await openPlaying(page, { recognition: false });
  await checkMe(page).click();
  await expect(page.getByText("“Check me” needs Chrome or Edge.")).toBeVisible();
  await expect(checkMe(page)).toHaveAttribute("aria-pressed", "false");

  await page.getByRole("button", { name: "Pause" }).click();
  await expect(stage(page)).toHaveAttribute("data-status", "paused");
  await page.locator('[data-i="1"]').click();
  expect((await lastSpoken(page))?.text).toBe("Venus");
});

test("leaving the reader stops speech and recognition", async ({ page }) => {
  await openPlaying(page);
  await listen(page).click();
  await checkMe(page).click();
  const cancelled = await page.evaluate(() => window.__speech.cancelled);

  await page.locator("body").press("Escape");
  await expect(page).toHaveURL("/");
  expect(await page.evaluate(() => window.__speech.cancelled)).toBeGreaterThan(cancelled);
  expect(await page.evaluate(() => window.__recognition()?.aborted)).toBe(true);
});

for (const [name, viewport] of [
  ["desktop", { width: 1280, height: 800 }],
  ["mobile", { width: 390, height: 844 }],
] as const) {
  test(`messages never cover the reader controls (${name})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openPlaying(page);
    await checkMe(page).click();
    await expect(page.getByText("Listening… read out loud.")).toBeVisible();
    // A normal click (no force): fails if the toast is on top of the button.
    await page.getByRole("button", { name: "Pause" }).click({ timeout: 2000 });
    await expect(stage(page)).toHaveAttribute("data-status", "paused");
  });
}
