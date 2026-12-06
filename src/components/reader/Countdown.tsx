import styles from "./reader.module.css";

/** The 3-2-1 shown before scrolling starts. Visual only: the play button already says what is happening. */
export function Countdown({ value }: { value: number }) {
  return (
    <div className={styles.countdown} aria-hidden="true" data-testid="countdown">
      {value}
    </div>
  );
}
