import type { ReactNode } from "react";
import type { TeleprompterStatus } from "@/hooks/useTeleprompter";
import { SPEEDS, type Wpm } from "@/lib/teleprompter/timing";
import styles from "./reader.module.css";

const PLAY_LABEL: Record<TeleprompterStatus, string> = {
  countdown: "Pause", // as in the legacy app: the countdown already counts as playing
  playing: "Pause",
  paused: "Play",
  ended: "Done",
};

type Props = {
  status: TeleprompterStatus;
  wpm: Wpm;
  onToggle: () => void;
  onRestart: () => void;
  onSpeed: (wpm: Wpm) => void;
  /** Extra controls added by later phases (Listen, Check me, Next). */
  children?: ReactNode;
};

export function ReaderControls({ status, wpm, onToggle, onRestart, onSpeed, children }: Props) {
  return (
    <div className={styles.controls}>
      <button type="button" className={styles.play} onClick={onToggle}>
        {PLAY_LABEL[status]}
      </button>

      <button type="button" onClick={onRestart} title="Start again (R)" aria-label="Restart">
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5" />
        </svg>
        <span className={styles.label}>Restart</span>
      </button>

      <div className={styles.speed} role="group" aria-label="Speed">
        {SPEEDS.map((s) => (
          <button key={s.wpm} type="button" aria-pressed={s.wpm === wpm} onClick={() => onSpeed(s.wpm)}>
            {s.label}
          </button>
        ))}
      </div>

      {children}
    </div>
  );
}
