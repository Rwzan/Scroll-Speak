"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { TeleprompterEngine } from "@/lib/teleprompter/engine";
import { COUNTDOWN_FROM, COUNTDOWN_STEP_MS, END_DELAY_MS } from "@/lib/teleprompter/timing";

export type TeleprompterStatus = "countdown" | "playing" | "paused" | "ended";

type Options = {
  wpm: number;
  /** Escape key. */
  onExit?: () => void;
  /** Called END_DELAY_MS after the last line is reached (the legacy end-screen delay). */
  onEnded?: () => void;
  /** Called on every restart (button or R key), before the countdown starts again. */
  onRestart?: () => void;
  /** Space plays/pauses unless this is false (the legacy app ignored Space on the end screen). */
  spaceToggles?: boolean;
};

/** Countdown 3 → 2 → 1 → done, one step every COUNTDOWN_STEP_MS. Timer ids go into `timers`. */
function scheduleCountdown(timers: number[], onStep: (n: number) => void, onDone: () => void) {
  let n = COUNTDOWN_FROM;
  const step = () => {
    n -= 1;
    if (n > 0) {
      onStep(n);
      timers.push(window.setTimeout(step, COUNTDOWN_STEP_MS));
    } else {
      onDone();
    }
  };
  timers.push(window.setTimeout(step, COUNTDOWN_STEP_MS));
}

function clearTimers(timers: number[]) {
  timers.splice(0).forEach((id) => window.clearTimeout(id));
}

/**
 * Wires TeleprompterEngine into React. The engine animates the DOM directly;
 * React state changes only for status (countdown / playing / paused / ended)
 * and the countdown number. See ARCHITECTURE.md §3.3.
 *
 * Mount the component with `key={passage.id}` so a new passage starts fresh.
 */
export function useTeleprompter({ wpm, onExit, onEnded, onRestart, spaceToggles = true }: Options) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLElement>(null);
  const engineRef = useRef<TeleprompterEngine | null>(null);
  const timersRef = useRef<number[]>([]);

  const [status, setStatus] = useState<TeleprompterStatus>("countdown");
  const [count, setCount] = useState(COUNTDOWN_FROM);

  // Latest onRestart for the stable restart() callback.
  const onRestartRef = useRef(onRestart);
  useEffect(() => {
    onRestartRef.current = onRestart;
  });

  const initialWpm = useEffectEvent(() => wpm);
  const handleEnd = useEffectEvent(() => {
    setStatus("ended");
    if (onEnded) timersRef.current.push(window.setTimeout(onEnded, END_DELAY_MS));
  });

  // Create the engine once per mount, measure, and start the countdown.
  useEffect(() => {
    const viewport = viewportRef.current;
    const text = textRef.current;
    const line = lineRef.current;
    const bar = barRef.current;
    if (!viewport || !text || !line || !bar) return;

    const timers = timersRef.current;
    const engine = new TeleprompterEngine({ viewport, text, line, bar }, initialWpm(), () => handleEnd());
    engineRef.current = engine;

    const remeasure = () => {
      engine.measure();
      engine.place();
    };
    remeasure();

    const resize = new ResizeObserver(remeasure);
    resize.observe(viewport);
    let alive = true;
    document.fonts?.ready.then(() => alive && remeasure());

    scheduleCountdown(timers, setCount, () => {
      engine.play();
      setStatus("playing");
    });

    return () => {
      alive = false;
      resize.disconnect();
      clearTimers(timers);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  // Next.js keeps visited pages alive in a hidden <Activity>: effects clean up
  // but state survives. Reset it when the page is hidden, so coming back
  // (browser Back) starts the passage fresh, as reopening it did in the legacy app.
  useLayoutEffect(
    () => () => {
      setStatus("countdown");
      setCount(COUNTDOWN_FROM);
    },
    [],
  );

  // Speed changes keep the reader at the same place in the text.
  useEffect(() => {
    engineRef.current?.setWpm(wpm);
  }, [wpm]);

  /** Play/pause. Ignored during the countdown, like the legacy app. After the end, plays again from the top. */
  const toggle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine || status === "countdown") return;
    if (engine.isPlaying) {
      engine.pause();
      setStatus("paused");
    } else {
      clearTimers(timersRef.current); // drop a pending onEnded
      engine.play();
      setStatus("playing");
    }
  }, [status]);

  /** Pause without toggling (used when a word is tapped, Phase 3). */
  const pause = useCallback(() => {
    const engine = engineRef.current;
    if (engine?.isPlaying) {
      engine.pause();
      setStatus("paused");
    }
  }, []);

  /** Back to the first line, then the countdown again. */
  const restart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const timers = timersRef.current;
    clearTimers(timers);
    engine.reset();
    onRestartRef.current?.();
    setCount(COUNTDOWN_FROM);
    setStatus("countdown");
    scheduleCountdown(timers, setCount, () => {
      engine.play();
      setStatus("playing");
    });
  }, []);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest("input, textarea, select, [contenteditable='true']")) return;

    if (e.key === "Escape") {
      onExit?.();
    } else if (e.code === "Space" && spaceToggles && !target?.closest("button, a")) {
      e.preventDefault();
      toggle();
    } else if (e.key === "r" || e.key === "R") {
      restart();
    }
  });

  useEffect(() => {
    const listener = (e: KeyboardEvent) => onKeyDown(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return {
    viewportRef,
    textRef,
    lineRef,
    barRef,
    status,
    count,
    toggle,
    pause,
    restart,
  };
}
