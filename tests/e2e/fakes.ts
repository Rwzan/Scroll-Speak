import { expect, type Page } from "@playwright/test";

/**
 * Fake Web Speech APIs for end-to-end tests: headless Chromium cannot really
 * speak or listen. The fakes record what the app asks for and let a test play
 * back recognition results and errors.
 */

export type FakeOptions = { recognition: boolean };

declare global {
  interface Window {
    __speech: { spoken: { text: string; rate: number; lang: string }[]; cancelled: number };
    __finishSpeech: () => void;
    /** Fire a word boundary event on the current utterance (Listen highlighting). */
    __boundary: (charIndex: number) => void;
    __say: (resultIndex: number, transcript: string, isFinal: boolean) => void;
    __failRecognition: (error: string) => void;
    __recognition: () => { started: boolean; aborted: boolean } | null;
  }
}

export async function installFakes(page: Page, { recognition }: FakeOptions) {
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
      window.__boundary = (charIndex) =>
        current?.onboundary?.({ name: "word", charIndex, charLength: 1 } as unknown as SpeechSynthesisEvent);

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


/**
 * Installs Playwright's fake clock and pauses it, before the page loads.
 * `clock.install()` alone keeps time flowing in real time, so a slow page load
 * (e.g. a dev-server compile) could let the countdown move on before the test
 * looks. Paused, timers and animation frames only advance with `clock.runFor`.
 */
export async function freezeClock(page: Page) {
  const start = new Date("2026-01-01T09:00:00Z");
  await page.clock.install({ time: start });
  await page.clock.pauseAt(new Date(start.getTime() + 1000));
}

/** Sonner shows toasts on its own timers, so with a frozen clock it needs a moment. */
export async function expectToast(page: Page, text: string) {
  await page.clock.runFor(100);
  await expect(page.getByText(text)).toBeVisible();
}

/**
 * Waits until the reader is on screen and its engine has placed the text.
 *
 * The prerendered reader arrives as a streamed Suspense chunk that React's
 * inline script reveals on a timer, and a frozen clock never fires timers. So
 * this advances the frozen clock one frame at a time until the engine is ready
 * (it then stops, so the countdown has moved by at most a frame or two).
 */
export async function waitForReader(page: Page) {
  const slider = page.getByRole("slider", { name: "Reading progress" });
  for (let i = 0; i < 200; i++) {
    if ((await slider.count()) > 0 && (await slider.getAttribute("aria-valuetext"))) return;
    await page.clock.runFor(16);
  }
  await expect(slider).toHaveAttribute("aria-valuetext", /of/);
}

/** The reading progress in percent, as the scrubber reports it. */
export async function progressPercent(page: Page): Promise<number> {
  return Number(await page.getByRole("slider", { name: "Reading progress" }).getAttribute("aria-valuenow"));
}

/**
 * Waits for a client navigation to land while the clock is frozen: Next.js and
 * React finish navigations (and reveal streamed content) on timers, so this
 * steps the clock a frame at a time, with short real pauses for the network,
 * until the URL matches (up to 15 s of real time).
 */
export async function stepUntilUrl(page: Page, url: string | RegExp) {
  const matches = () => (typeof url === "string" ? new URL(page.url()).pathname === url : url.test(page.url()));
  const deadline = Date.now() + 15_000;
  while (!matches() && Date.now() < deadline) {
    await page.clock.runFor(16);
    await page.waitForTimeout(25);
  }
  await expect(page).toHaveURL(url);
}

/** Goes to `path` and waits until React has hydrated (click handlers attached). */
export async function gotoReady(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator("html")).toHaveAttribute("data-hydrated", "");
}

/**
 * The reader opens idle (ADR-35): the reader chooses how to start. This presses
 * "Start reading" (or "Read aloud", which switches Check me on first).
 */
export async function startReading(page: Page, { aloud = false }: { aloud?: boolean } = {}) {
  await page
    .getByRole("region", { name: "Reading stage" })
    .getByRole("button", { name: aloud ? "Read aloud" : /^(Start reading|Continue)$/ })
    .click();
}
