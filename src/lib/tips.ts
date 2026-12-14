"use client";

import { useSyncExternalStore } from "react";
import { createLocalStore } from "@/lib/local-store";

/**
 * One-time tips. "Tap any word to hear it" shows in the reader until it is
 * dismissed or a word is tapped, then never again in this browser.
 */
const tapTip = createLocalStore<boolean>("ss:tip-tap-word", (raw) => raw === true, false);

/** True on the server and during hydration, so the tip never flashes for people who've seen it. */
export function useTapTipSeen(): boolean {
  return useSyncExternalStore(tapTip.subscribe, tapTip.read, () => true);
}

export function markTapTipSeen() {
  if (!tapTip.read()) tapTip.write(true);
}
