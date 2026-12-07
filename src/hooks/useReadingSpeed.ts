"use client";

import { createLocalStore } from "@/lib/local-store";
import { DEFAULT_TEXT_SCALE, DEFAULT_WPM, isTextScale, isWpm, type TextScale, type Wpm } from "@/lib/teleprompter/timing";

/** Same key and format ("140") as the legacy app, so a saved speed carries over. */
const speedStore = createLocalStore<Wpm>("wpm", (raw) => (isWpm(raw) ? raw : DEFAULT_WPM), DEFAULT_WPM);
const textScaleStore = createLocalStore<TextScale>(
  "textScale",
  (raw) => (isTextScale(raw) ? raw : DEFAULT_TEXT_SCALE),
  DEFAULT_TEXT_SCALE,
);

/** Reading speed in words per minute, persisted in localStorage under "wpm". */
export function useReadingSpeed(): [Wpm, (wpm: Wpm) => void] {
  return [speedStore.useValue(), speedStore.write];
}

/** Reader text size (a multiplier of the base size), persisted under "textScale". */
export function useTextScale(): [TextScale, (scale: TextScale) => void] {
  return [textScaleStore.useValue(), textScaleStore.write];
}
