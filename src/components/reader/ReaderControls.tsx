"use client";

import { MicIcon, PauseIcon, PlayIcon, RotateCcwIcon, SkipBackIcon, SkipForwardIcon, Volume2Icon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { TeleprompterStatus } from "@/hooks/useTeleprompter";
import { SPEEDS, type Wpm } from "@/lib/teleprompter/timing";
import { cn } from "@/lib/utils";

/**
 * Buttons on the stage use the stage tokens, in light and dark. "On" (aria-pressed) is burgundy
 * on a burgundy tint in light (gold-soft on cream was 1.7:1 and read as disabled), gold in dark.
 */
export const stageButton =
  "border-stage-line bg-stage-control text-stage-ink hover:bg-stage-control hover:border-gold hover:text-stage-ink aria-pressed:border-burgundy aria-pressed:bg-burgundy/10 aria-pressed:text-burgundy aria-pressed:hover:text-burgundy dark:aria-pressed:border-gold dark:aria-pressed:bg-gold/10 dark:aria-pressed:text-gold-soft dark:aria-pressed:hover:text-gold-soft";

const PLAY_LABEL: Record<TeleprompterStatus, string> = {
  idle: "Play",
  countdown: "Pause",
  playing: "Pause",
  paused: "Play",
  ended: "Read again",
};

/** The reader's keyboard, shown in the Play button's tooltip (hover or keyboard focus). */
const SHORTCUTS = "Space: play or pause · ←/→: jump · ↑/↓: one line · H: hear the line · R: restart · Esc: pause, then leave";

/** While reading on a phone (or a short landscape screen), these step aside so the text has the room. */
const asideWhileReading = "max-sm:group-data-[status=playing]/stage:hidden";
const asideOnShortScreens = "[@media(max-height:520px)]:group-data-[status=playing]/stage:hidden";

type Props = {
  status: TeleprompterStatus;
  wpm: Wpm;
  hasPrevious: boolean;
  listening: boolean;
  checking: boolean;
  /** Words "Check me" has heard so far (shown on the button while it listens). */
  heardCount: number;
  /** Speech recognition exists in this browser. */
  speechSupported: boolean;
  onToggle: () => void;
  onRestart: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSpeed: (wpm: Wpm) => void;
  onListen: () => void;
  onCheckMe: () => void;
};

function IconButton({
  label,
  tip,
  children,
  className,
  ...props
}: { label: string; tip?: string; children: ReactNode } & Parameters<typeof Button>[0]) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          (
            <Button
              variant="outline"
              size="icon"
              aria-label={label}
              className={cn("size-12 rounded-full", stageButton, className)}
              {...props}
            />
          ) as ReactElement
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{tip ?? label}</TooltipContent>
    </Tooltip>
  );
}

export function ReaderControls(props: Props) {
  const { status, wpm, hasPrevious, listening, checking, heardCount, speechSupported } = props;
  const playing = status === "playing" || status === "countdown";
  const label = PLAY_LABEL[status];

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] font-heading">
      <ToggleGroup
        aria-label="Reading speed"
        value={[String(wpm)]}
        onValueChange={(v) => v[0] && props.onSpeed(Number(v[0]) as Wpm)}
        spacing={0}
        className={cn("overflow-hidden rounded-full border border-stage-line", asideOnShortScreens)}
      >
        {SPEEDS.map((s) => (
          <ToggleGroupItem
            key={s.wpm}
            value={String(s.wpm)}
            className="h-11 rounded-none! px-3.5 text-[15px] text-stage-ink hover:bg-stage-control hover:text-stage-ink focus-visible:outline-offset-[-3px] aria-pressed:bg-paper aria-pressed:font-bold aria-pressed:text-paper-ink dark:aria-pressed:bg-gold/15 dark:aria-pressed:text-gold-soft"
          >
            {s.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex items-center gap-3">
        {hasPrevious && (
          <IconButton label="Previous passage" onClick={props.onPrevious} className={asideWhileReading}>
            <SkipBackIcon className="size-5" aria-hidden="true" />
          </IconButton>
        )}
        <IconButton label="Restart (R)" aria-keyshortcuts="R" onClick={props.onRestart}>
          <RotateCcwIcon className="size-5" aria-hidden="true" />
        </IconButton>
        <Tooltip>
          <TooltipTrigger
            render={
              (
                <Button
                  onClick={props.onToggle}
                  aria-label={label}
                  aria-keyshortcuts="Space"
                  className="seal size-[72px] rounded-full bg-primary text-primary-foreground shadow-[0_10px_30px_-10px_color-mix(in_srgb,var(--primary)_80%,transparent)] hover:bg-primary hover:brightness-110"
                />
              ) as ReactElement
            }
          >
            {playing ? (
              <PauseIcon className="size-7 fill-current" aria-hidden="true" />
            ) : (
              <PlayIcon className="size-7 translate-x-0.5 fill-current" aria-hidden="true" />
            )}
          </TooltipTrigger>
          <TooltipContent className="max-w-[300px] text-center">{SHORTCUTS}</TooltipContent>
        </Tooltip>
        <IconButton label="Next passage" onClick={props.onNext} className={asideWhileReading}>
          <SkipForwardIcon className="size-5" aria-hidden="true" />
        </IconButton>
      </div>

      <div className={cn("flex gap-2.5", asideOnShortScreens)}>
        <Button
          variant="outline"
          onClick={props.onListen}
          aria-pressed={listening}
          className={cn("h-12 gap-2 rounded-full px-4 text-[15px]", stageButton)}
        >
          <Volume2Icon className="size-5" aria-hidden="true" />
          Listen
        </Button>
        <Button
          variant="outline"
          onClick={props.onCheckMe}
          aria-pressed={checking}
          aria-describedby={speechSupported ? undefined : "check-me-unsupported"}
          className={cn("h-12 gap-2 rounded-full px-4 text-[15px]", stageButton, !speechSupported && "opacity-60")}
        >
          {checking ? (
            <span className="relative grid size-5 place-items-center" aria-hidden="true">
              <MicIcon className="size-5" />
              <span className="absolute -top-0.5 -right-0.5 size-2.5 animate-pulse rounded-full bg-burgundy ring-2 ring-stage-control dark:bg-gold-soft" />
            </span>
          ) : (
            <MicIcon className="size-5" aria-hidden="true" />
          )}
          Check me
          {checking && <span className="font-sans font-semibold tabular-nums"> · {heardCount}</span>}
        </Button>
        {!speechSupported && (
          <span id="check-me-unsupported" className="sr-only">
            Needs Chrome or Edge
          </span>
        )}
      </div>
    </div>
  );
}
