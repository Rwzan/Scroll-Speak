import styles from "./reader.module.css";

/** The empty reading stage, shown for the instant moment before a passage renders. */
export function StageFallback() {
  return (
    <section className={styles.stage} aria-label="Reading stage" aria-busy="true">
      <div className={`${styles.ornament} ${styles.left}`} aria-hidden="true" />
      <div className={`${styles.ornament} ${styles.right}`} aria-hidden="true" />
    </section>
  );
}
