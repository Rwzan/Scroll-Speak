import { nearestLine, textYUnderLine, uniqueLineTops, wordState } from "./lines";
import {
  durationMs,
  offsetAt,
  progressAt,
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
  /** Progress bar fill. Its width is set by the engine. */
  bar: HTMLElement;
};

/**
 * The scrolling loop, framework-free. It writes transform, progress width and
 * word `data-state` straight to the DOM every frame, so React never re-renders
 * while the text moves. React only hears about the end, through `onEnd`.
 *
 * A port of the legacy measure() / place() / tick() functions.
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
  private ended = false;
  private lastTimestamp = 0;
  private frame = 0;

  constructor(
    private readonly els: TeleprompterElements,
    private wpm: number,
    private readonly onEnd: () => void,
  ) {}

  get isPlaying() {
    return this.playing;
  }

  get progress() {
    return progressAt(this.elapsed, this.duration);
  }

  /** Reads layout from the DOM. Call after mount, on resize and when fonts load. */
  measure() {
    const { viewport, text, line } = this.els;
    this.words = Array.from(text.querySelectorAll<HTMLElement>("[data-i]"));
    this.lineY = readingLineY(viewport.clientHeight);
    line.style.top = `${this.lineY}px`;
    this.lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 40;
    this.wordTops = this.words.map((w) => w.offsetTop);
    this.lineTops = uniqueLineTops(this.wordTops);
    const first = this.wordTops[0] ?? 0;
    const last = this.wordTops[this.wordTops.length - 1] ?? 0;
    this.layout = scrollLayout(this.lineY, first, last, this.lineHeight);

    const newDuration = durationMs(this.words.length, this.wpm);
    this.elapsed = rescaleElapsed(this.elapsed, this.duration, newDuration);
    this.duration = newDuration;
    this.currentLine = Number.NaN; // force a highlight refresh on the next place()
  }

  /** Applies the current position to the DOM. */
  place() {
    const p = this.progress;
    const y = offsetAt(p, this.layout);
    this.els.text.style.transform = `translateY(${y}px)`;
    this.els.bar.style.width = `${p * 100}%`;

    const line = nearestLine(this.lineTops, textYUnderLine(this.lineY, y, this.lineHeight));
    if (line !== this.currentLine) {
      this.currentLine = line;
      this.words.forEach((w, i) => (w.dataset.state = wordState(this.wordTops[i], line)));
    }

    if (p >= 1 && !this.ended) {
      this.ended = true;
      this.pause();
      this.onEnd();
    }
  }

  play() {
    if (this.ended) {
      this.elapsed = 0;
      this.ended = false;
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
    this.ended = false;
    this.place();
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

  private tick = (timestamp: number) => {
    if (!this.playing) return;
    this.elapsed += timestamp - this.lastTimestamp;
    this.lastTimestamp = timestamp;
    this.place();
    if (this.playing) this.frame = requestAnimationFrame(this.tick);
  };
}
