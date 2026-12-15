"use client";

import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion, useReducedMotion } from "@/hooks/useReducedMotion";
import { TeleprompterEngine } from "@/lib/teleprompter/engine";
import { COUNTDOWN_FROM, COUNTDOWN_STEP_MS, END_DELAY_MS } from "@/lib/teleprompter/timing";

/**
 * idle: waiting for the reader to start (always on arrival: the reader chooses
 * when, and whether to read aloud) · countdown: 3-2-1 before scrolling ·
 * playing · paused · ended
 */
export type TeleprompterStatus = "idle" | "countdown" | "playing" | "paused" | "ended";

type Options = {
  wpm: number;
  /** Start at this fraction of the passage (resume). */
  startAt?: number;
  /** Escape key. */
  onExit?: () => void;
  /** Called once the last line has had time to be read (engine.endHoldMs, at least END_DELAY_MS). */
  onEnded?: () => void;
  /** Called on every restart (button or R key), before the countdown starts again. */
  onRestart?: () => void;
  /** Keyboard shortcuts are active unless this is false (e.g. while the end screen is shown). */
  keyboard?: boolean;
  /** H: hear the line on the reading line (the keyboard way to "tap a word"). */
  onHearLine?: () => void;
};

/** Seek step for ← / → (fraction of the passage). */
const KEY_SEEK = 0.05;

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
 * Wires TeleprompterEngine into React (ARCHITECTURE.md §3.1, §3.3). The engine
 * animates the DOM directly; React state changes only for the status and the
 * countdown number. Mount with `key={passage.id}`.
 */
export function useTeleprompter({ wpm, startAt = 0, onExit, onEnded, onRestart, keyboard = true, onHearLine }: Options) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const totalRef = useRef<HTMLSpanElement>(null);
  const engineRef = useRef<TeleprompterEngine | null>(null);
  const timersRef = useRef<number[]>([]);

  const reducedMotion = useReducedMotion();
  // null = just mounted: idle, waiting for the reader to start.
  const [state, setState] = useState<TeleprompterStatus | null>(null);
  const status: TeleprompterStatus = state ?? "idle";
  const [count, setCount] = useState(COUNTDOWN_FROM);

  const onRestartRef = useRef(onRestart);
  useEffect(() => {
    onRestartRef.current = onRestart;
  });

  const initial = useEffectEvent(() => ({ wpm, startAt }));
  const handleEnd = useEffectEvent(() => {
    setState("ended");
    const hold = engineRef.current?.endHoldMs() ?? END_DELAY_MS;
    if (onEnded) timersRef.current.push(window.setTimeout(onEnded, hold));
  });

  const startCountdown = useCallback((engine: TeleprompterEngine) => {
    scheduleCountdown(timersRef.current, setCount, () => {
      engine.play();
      setState("playing");
    });
  }, []);

  // Create the engine once per mount (and again when Next.js shows a hidden page).
  useEffect(() => {
    const viewport = viewportRef.current;
    const text = textRef.current;
    const line = lineRef.current;
    const progress = progressRef.current;
    if (!viewport || !text || !line || !progress) return;

    const timers = timersRef.current;
    const { wpm, startAt } = initial();
    const engine = new TeleprompterEngine(
      { viewport, text, line, progress, elapsed: elapsedRef.current, total: totalRef.current },
      wpm,
      () => handleEnd(),
    );
    engineRef.current = engine;

    const remeasure = () => {
      engine.measure();
      engine.place();
    };
    remeasure();
    if (startAt > 0) engine.seek(startAt);

    // The viewport (window resize) and the text block (text-size change) both affect layout.
    const resize = new ResizeObserver(remeasure);
    resize.observe(viewport);
    resize.observe(text);
    let alive = true;
    document.fonts?.ready.then(() => alive && remeasure());

    return () => {
      alive = false;
      resize.disconnect();
      clearTimers(timers);
      engine.destroy();
      engineRef.current = null;
    };
  }, [startCountdown]);

  // Next.js keeps visited pages alive in a hidden <Activity> (ADR-6): effects
  // clean up but state survives. Reset on hide so a return starts fresh.
  useLayoutEffect(
    () => () => {
      setState(null);
      setCount(COUNTDOWN_FROM);
    },
    [],
  );

  useEffect(() => {
    engineRef.current?.setWpm(wpm);
  }, [wpm]);

  const play = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    clearTimers(timersRef.current); // a pending countdown or end screen
    engine.play();
    setState("playing");
  }, []);

  const pause = useCallback(() => {
    const engine = engineRef.current;
    if (engine?.isPlaying) {
      engine.pause();
      setState("paused");
    }
  }, []);

  /** From idle: the 3-2-1, then scrolling (straight to scrolling with reduced motion). */
  const begin = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    clearTimers(timersRef.current);
    if (prefersReducedMotion()) {
      play();
      return;
    }
    setCount(COUNTDOWN_FROM);
    setState("countdown");
    startCountdown(engine);
  }, [play, startCountdown]);

  /** Play/pause. Ignored during the countdown. Idle starts with the countdown; after the end, plays again from the top. */
  const toggle = useCallback(() => {
    if (status === "countdown") return;
    if (status === "idle") begin();
    else if (engineRef.current?.isPlaying) pause();
    else play();
  }, [status, pause, play, begin]);

  /** Back to the first line; then the countdown, or idle with reduced motion. */
  const restart = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    clearTimers(timersRef.current);
    engine.reset();
    onRestartRef.current?.();
    setCount(COUNTDOWN_FROM);
    if (prefersReducedMotion()) {
      setState("idle");
    } else {
      setState("countdown");
      startCountdown(engine);
    }
  }, [startCountdown]);

  const afterSeek = useCallback((engine: TeleprompterEngine) => {
    if (engine.ended) return; // seeking to the very end ends the passage
    if (!engine.isPlaying) setState("paused");
  }, []);

  /** Jump to a fraction (0–1). Cancels a countdown; keeps playing if playing. */
  const seek = useCallback(
    (progress: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      clearTimers(timersRef.current);
      engine.seek(progress);
      afterSeek(engine);
    },
    [afterSeek],
  );

  /** Bring word `index` to the reading line (used to follow the voice during Listen). */
  const seekToWord = useCallback(
    (index: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      clearTimers(timersRef.current);
      engine.seekToWord(index);
      afterSeek(engine);
    },
    [afterSeek],
  );

  /** ↑ / ↓: one line back or forward (paused afterwards, like a seek). */
  const stepLine = useCallback(
    (delta: number) => {
      const engine = engineRef.current;
      if (!engine) return;
      clearTimers(timersRef.current);
      engine.stepLine(delta);
      afterSeek(engine);
    },
    [afterSeek],
  );

  const getProgress = useCallback(() => engineRef.current?.progress ?? 0, []);
  const currentWordIndex = useCallback(() => engineRef.current?.currentWordIndex() ?? 0, []);
  const currentLineWords = useCallback(() => engineRef.current?.currentLineWords() ?? [], []);

  /** Space pressed on a stage button plays/pauses; its own activation (on keyup) is cancelled. */
  const spaceTookOver = useRef(false);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest("input, textarea, select, [contenteditable='true'], [role='menu'], [role='dialog']")) return;

    if (e.key === "Escape") {
      // While reading, Escape pauses first; a second Escape (or one when stopped) leaves.
      if (keyboard && (status === "playing" || status === "countdown")) {
        if (status === "countdown") {
          clearTimers(timersRef.current);
          setState("idle");
        } else pause();
        return;
      }
      onExit?.();
      return;
    }
    if (!keyboard || target?.closest("[role='slider']")) return; // the scrubber handles its own keys

    if (e.code === "Space") {
      // Everywhere on the stage, Space is play/pause, also when a button has focus.
      e.preventDefault();
      if (target?.closest("button")) spaceTookOver.current = true;
      if (!e.repeat) toggle();
    } else if (e.key === "r" || e.key === "R") {
      restart();
    } else if (e.key === "h" || e.key === "H") {
      onHearLine?.();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      seek(getProgress() + (e.key === "ArrowRight" ? KEY_SEEK : -KEY_SEEK));
    } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      stepLine(e.key === "ArrowDown" ? 1 : -1);
    }
  });

  useEffect(() => {
    const down = (e: KeyboardEvent) => onKeyDown(e);
    // A focused button activates on keyup: cancel that when Space already played or paused.
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space" && spaceTookOver.current) {
        e.preventDefault();
        spaceTookOver.current = false;
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  return {
    viewportRef,
    textRef,
    lineRef,
    progressRef,
    elapsedRef,
    totalRef,
    status,
    count,
    reducedMotion,
    play,
    begin,
    pause,
    toggle,
    restart,
    seek,
    seekToWord,
    stepLine,
    getProgress,
    currentWordIndex,
    currentLineWords,
  };
}
