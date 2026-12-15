import { nearestLine, textYUnderLine, uniqueLineTops, wordState } from "./lines";
import {
  durationMs,
  endHoldMs,
  formatClock,
  offsetAt,
  progressAt,
  progressForLine,
  readingLineY,
  rescaleElapsed,
  scrollLayout,
  type ScrollLayout,
} from "./timing";

export type TeleprompterElements = {
  /** The clipped window the text scrolls through. */
  viewport: HTMLElement;
  /** The moving text block. Word spans inside it carry `data-i`. */
  text: HTMLElement;
  /** The horizontal reading line. Its `top` is set by the engine. */
  line: HTMLElement;
  /**
   * The progress scrubber (a role="slider" element). The engine sets the CSS
   * variable `--progress` (0–1) and aria-valuenow / aria-valuetext on it.
   */
  progress: HTMLElement;
  /** Optional "0:24" and "0:58" labels. */
  elapsed?: HTMLElement | null;
  total?: HTMLElement | null;
};

/**
 * The scrolling loop, framework-free. It writes transform, progress and word
 * `data-state` straight to the DOM every frame, so React never re-renders
 * while the text moves. React only hears about the end, through `onEnd`.
 * (ARCHITECTURE.md §3.3; ADR-3 explains why this is a class.)
 */
export class TeleprompterEngine {
  private words: HTMLElement[] = [];
  private wordTops: number[] = [];
  private lineTops: number[] = [];
  private lineY = 0;
  private lineHeight = 40;
  private layout: ScrollLayout = { y0: 0, distance: 1 };
  private duration = 0;
  private elapsed = 0;
  private currentLine = Number.NaN;
  private playing = false;
  private hasEnded = false;
  private lastTimestamp = 0;
  private frame = 0;
  private lastPercent = -1;
  private lastSecond = -1;

  constructor(
    private readonly els: TeleprompterElements,
    private wpm: number,
    private readonly onEnd: () => void,
  ) {}

  get isPlaying() {
    return this.playing;
  }

  get ended() {
    return this.hasEnded;
  }

  get progress() {
    return progressAt(this.elapsed, this.duration);
  }

  /** How long to hold the last line on the reading line before the end screen. */
  endHoldMs() {
    const lastTop = this.lineTops[this.lineTops.length - 1];
    const onLastLine = lastTop === undefined ? 0 : this.wordTops.filter((t) => t === lastTop).length;
    return endHoldMs(onLastLine, this.wpm);
  }

  /** Reads layout from the DOM. Call after mount, on resize, font load and text-size change. */
  measure() {
    const { viewport, text, line } = this.els;
    this.words = Array.from(text.querySelectorAll<HTMLElement>("[data-i]"));
    this.lineY = readingLineY(viewport.clientHeight);
    line.style.top = `${this.lineY}px`;
    this.lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 40;
    line.style.setProperty("--line-h", `${this.lineHeight}px`); // the reading band is one line tall
    this.wordTops = this.words.map((w) => w.offsetTop);
    this.lineTops = uniqueLineTops(this.wordTops);
    const first = this.wordTops[0] ?? 0;
    const last = this.wordTops[this.wordTops.length - 1] ?? 0;
    this.layout = scrollLayout(this.lineY, first, last, this.lineHeight);

    const newDuration = durationMs(this.words.length, this.wpm);
    this.elapsed = rescaleElapsed(this.elapsed, this.duration, newDuration);
    this.duration = newDuration;
    this.currentLine = Number.NaN; // force a highlight refresh on the next place()
    this.lastSecond = -1;
    if (this.els.total) this.els.total.textContent = formatClock(this.duration);
  }

  /** Applies the current position to the DOM. */
  place() {
    const p = this.progress;
    const y = offsetAt(p, this.layout);
    this.els.text.style.transform = `translateY(${y}px)`;
    this.writeProgress(p);

    const line = nearestLine(this.lineTops, textYUnderLine(this.lineY, y, this.lineHeight));
    if (line !== this.currentLine) {
      this.currentLine = line;
      this.words.forEach((w, i) => (w.dataset.state = wordState(this.wordTops[i], line)));
    }

    if (p >= 1 && !this.hasEnded) {
      this.hasEnded = true;
      this.pause();
      this.onEnd();
    }
  }

  play() {
    if (this.hasEnded) {
      this.elapsed = 0;
      this.hasEnded = false;
    }
    this.playing = true;
    this.lastTimestamp = performance.now();
    cancelAnimationFrame(this.frame);
    this.frame = requestAnimationFrame(this.tick);
  }

  pause() {
    this.playing = false;
    cancelAnimationFrame(this.frame);
  }

  /** Back to the first line, paused. */
  reset() {
    this.pause();
    this.elapsed = 0;
    this.hasEnded = false;
    this.place();
  }

  /** Jump to a fraction of the passage (0–1). Keeps playing if it was playing. */
  seek(progress: number) {
    const p = Math.min(Math.max(progress, 0), 1);
    this.elapsed = p * this.duration;
    if (p < 1) this.hasEnded = false;
    this.lastTimestamp = performance.now();
    this.place();
  }

  /** Jump so that word `index` sits on the reading line. */
  seekToWord(index: number) {
    const top = this.wordTops[index];
    if (top === undefined) return;
    this.seek(progressForLine(top, this.wordTops[0] ?? 0, this.layout.distance));
  }

  /** Indices of the words on the line under the reading line (empty before the first layout). */
  currentLineWords(): number[] {
    const out: number[] = [];
    this.wordTops.forEach((top, i) => {
      if (top === this.currentLine) out.push(i);
    });
    return out;
  }

  /** The first word on the line under the reading line, or 0. */
  currentWordIndex(): number {
    return Math.max(this.wordTops.indexOf(this.currentLine), 0);
  }

  /** Move the reading line `delta` lines up (negative) or down, staying inside the passage. */
  stepLine(delta: number) {
    const k = Math.max(this.lineTops.indexOf(this.currentLine), 0);
    const target = this.lineTops[Math.min(Math.max(k + delta, 0), this.lineTops.length - 1)];
    const index = this.wordTops.indexOf(target);
    if (index >= 0) this.seekToWord(index);
  }

  setWpm(wpm: number) {
    if (wpm === this.wpm) return;
    this.wpm = wpm;
    this.measure();
    this.place();
  }

  destroy() {
    this.pause();
  }

  private writeProgress(p: number) {
    const el = this.els.progress;
    el.style.setProperty("--progress", String(p));
    const percent = Math.round(p * 100);
    if (percent !== this.lastPercent) {
      this.lastPercent = percent;
      el.setAttribute("aria-valuenow", String(percent));
    }
    const second = Math.floor(this.elapsed / 1000);
    if (second !== this.lastSecond) {
      this.lastSecond = second;
      const clock = formatClock(this.elapsed);
      el.setAttribute("aria-valuetext", `${clock} of ${formatClock(this.duration)}`);
      if (this.els.elapsed) this.els.elapsed.textContent = clock;
    }
  }

  private tick = (timestamp: number) => {
    if (!this.playing) return;
    this.elapsed += timestamp - this.lastTimestamp;
    this.lastTimestamp = timestamp;
    this.place();
    if (this.playing) this.frame = requestAnimationFrame(this.tick);
  };
}
