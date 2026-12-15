"use client";

import { useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";
import { cn } from "@/lib/utils";

type Props = {
  /** The slider element; the engine sets `--progress` and aria-valuenow / aria-valuetext on it. */
  ref: Ref<HTMLDivElement>;
  elapsedRef: Ref<HTMLSpanElement>;
  totalRef: Ref<HTMLSpanElement>;
  /** Current fraction, read when the keyboard moves the thumb. */
  getProgress: () => number;
  onSeek: (progress: number) => void;
  className?: string;
};

const KEY_STEP = 0.05;

/**
 * The reading progress as a slider: drag or click to jump, ←/→/Home/End on the
 * keyboard. Its position is written by the engine every frame (no re-render).
 */
export function ProgressScrubber({ ref, elapsedRef, totalRef, getProgress, onSeek, className }: Props) {
  const dragging = useRef(false);

  const fractionAt = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0;
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onSeek(fractionAt(e));
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (dragging.current) onSeek(fractionAt(e));
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    dragging.current = false;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const p = getProgress();
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? p + KEY_STEP
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? p - KEY_STEP
          : e.key === "Home"
            ? 0
            : e.key === "End"
              ? 0.999 // just before the end: End jumps to the last line without finishing
              : null;
    if (next === null) return;
    e.preventDefault();
    onSeek(next);
  };

  return (
    <div className={cn("flex items-center gap-3 font-sans text-sm text-stage-mute tabular-nums", className)}>
      <span ref={elapsedRef} className="w-10 text-right">
        0:00
      </span>
      <div
        ref={ref}
        role="slider"
        tabIndex={0}
        aria-label="Reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={0}
        data-testid="progress"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className="group relative flex h-11 flex-1 cursor-pointer touch-none items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ ["--progress" as string]: 0 }}
      >
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-word-ahead transition-[height] group-hover:h-1.5">
          <div
            className="absolute inset-y-0 left-0 w-[calc(var(--progress)*100%)] rounded-full bg-linear-to-r from-burgundy to-gold"
          />
        </div>
        <div className="pointer-events-none absolute top-1/2 left-[calc(var(--progress)*100%)] size-3.5 -translate-1/2 rounded-full bg-burgundy shadow-[0_0_0_4px_color-mix(in_srgb,var(--burgundy)_22%,transparent)] dark:bg-gold-soft dark:shadow-[0_0_0_4px_color-mix(in_srgb,var(--gold-soft)_25%,transparent)] transition-transform group-hover:scale-125" />
      </div>
      <span ref={totalRef} className="w-10">
        0:00
      </span>
    </div>
  );
}
