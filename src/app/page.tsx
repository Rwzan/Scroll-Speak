import { Library } from "@/components/home/Library";
import styles from "@/components/home/home.module.css";
import { BookIntro } from "@/components/intro/BookIntro";

export default function Home() {
  return (
    <div className={styles.root}>
      <BookIntro />
      <div className={`${styles.ornament} ${styles.left}`} aria-hidden="true" />
      <div className={`${styles.ornament} ${styles.right}`} aria-hidden="true" />

      <div className={styles.wrap}>
        <main className={styles.page}>
          <div className={styles.mast}>
            <div className={styles.seal}>
              <i />
              READ · SPEAK · LEARN
              <i />
            </div>
            <h1 className={styles.title}>Scroll &amp; Speak</h1>
            <p className={styles.arabic} lang="ar" dir="rtl">
              الطلاقة ثمرةُ القراءة المتصلة والممارسة اليومية
            </p>
            <p className={styles.lede}>
              Choose a subject. A curious passage will rise slowly up the page — read it aloud at a speaker&apos;s
              pace, and leave a little wiser.
            </p>
          </div>
          <div className={styles.divider} aria-hidden="true" />

          <Library />

          <p className={styles.tip}>
            Press Space to pause · tap any word to hear it spoken · turn on “Check me” to see the words you read
            aloud.
          </p>
        </main>
      </div>
    </div>
  );
}
