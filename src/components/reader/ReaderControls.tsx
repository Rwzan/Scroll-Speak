"use client";

import { MicIcon, PauseIcon, PlayIcon, RotateCcwIcon, SkipBackIcon, SkipForwardIcon, Volume2Icon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { TeleprompterStatus } from "@/hooks/useTeleprompter";
import { SPEEDS, type Wpm } from "@/lib/teleprompter/timing";
import { cn } from "@/lib/utils";

/** Buttons on the stage use the stage tokens, in light and dark. */
export const stageButton =
  "border-stage-line bg-stage-control text-stage-ink hover:bg-stage-control hover:border-gold hover:text-stage-ink aria-pressed:border-gold aria-pressed:text-gold-soft dark:aria-pressed:text-gold-soft aria-pressed:bg-stage-control";

const PLAY_LABEL: Record<TeleprompterStatus, string> = {
  idle: "Play",
  countdown: "Pause",
  playing: "Pause",
  paused: "Play",
  ended: "Read again",
};

type Props = {
  status: TeleprompterStatus;
  wpm: Wpm;
  hasPrevious: boolean;
  listening: boolean;
  checking: boolean;
  onToggle: () => void;
  onRestart: () => void;
  onPrevious: () => void;
  onNext: () => void;
  onSpeed: (wpm: Wpm) => void;
  onListen: () => void;
  onCheckMe: () => void;
};

function IconButton({ label, children, ...props }: { label: string; children: ReactNode } & Parameters<typeof Button>[0]) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          (
            <Button variant="outline" size="icon" aria-label={label} className={cn("size-12 rounded-full", stageButton)} {...props} />
          ) as ReactElement
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function ReaderControls(props: Props) {
  const { status, wpm, hasPrevious, listening, checking } = props;
  const playing = status === "playing" || status === "countdown";
  const label = PLAY_LABEL[status];

  return (
    <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] font-heading">
      <ToggleGroup
        aria-label="Reading speed"
        value={[String(wpm)]}
        onValueChange={(v) => v[0] && props.onSpeed(Number(v[0]) as Wpm)}
        spacing={0}
        className="overflow-hidden rounded-full border border-stage-line"
      >
        {SPEEDS.map((s) => (
          <ToggleGroupItem
            key={s.wpm}
            value={String(s.wpm)}
            className="h-11 rounded-none! px-3.5 text-[15px] text-stage-ink hover:bg-stage-control hover:text-stage-ink aria-pressed:bg-paper aria-pressed:font-bold aria-pressed:text-paper-ink"
          >
            {s.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>

      <div className="flex items-center gap-3">
        <IconButton label="Previous passage" onClick={props.onPrevious} disabled={!hasPrevious}>
          <SkipBackIcon className="size-5" />
        </IconButton>
        <IconButton label="Restart (R)" onClick={props.onRestart}>
          <RotateCcwIcon className="size-5" />
        </IconButton>
        <Button
          onClick={props.onToggle}
          aria-label={label}
          className="seal size-[72px] rounded-full bg-primary text-primary-foreground shadow-[0_10px_30px_-10px_color-mix(in_srgb,var(--primary)_80%,transparent)] hover:bg-primary hover:brightness-110"
        >
          {playing ? <PauseIcon className="size-7 fill-current" /> : <PlayIcon className="size-7 translate-x-0.5 fill-current" />}
        </Button>
        <IconButton label="Next passage" onClick={props.onNext}>
          <SkipForwardIcon className="size-5" />
        </IconButton>
      </div>

      <div className="flex gap-2.5">
        <Button
          variant="outline"
          onClick={props.onListen}
          aria-pressed={listening}
          aria-label="Listen"
          className={cn("h-12 gap-2 rounded-full px-4 text-[15px]", stageButton)}
        >
          <Volume2Icon className="size-5" />
          <span className="max-sm:hidden">Listen</span>
        </Button>
        <Button
          variant="outline"
          onClick={props.onCheckMe}
          aria-pressed={checking}
          aria-label="Check me"
          className={cn("h-12 gap-2 rounded-full px-4 text-[15px]", stageButton)}
        >
          <MicIcon className="size-5" />
          <span className="max-sm:hidden">Check me</span>
        </Button>
      </div>
    </div>
  );
}
