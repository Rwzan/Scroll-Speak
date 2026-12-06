import type { Ref } from "react";
import styles from "./reader.module.css";

/** The fill width is written by the engine every frame, not through React state. */
export function ProgressBar({ ref }: { ref: Ref<HTMLElement> }) {
  return (
    <div className={styles.progress} aria-hidden="true">
      <i ref={ref} data-testid="progress" />
    </div>
  );
}
