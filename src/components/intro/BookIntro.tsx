"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./intro.module.css";

const LEAVES = 16;
const FLIPPED = 11;

/**
 * Set once the intro has run in this page load. A full page load starts the
 * module fresh (so the intro plays, as in the legacy app); coming back to the
 * library from a passage is a client navigation, so it does not play again.
 */
let playedThisLoad = false;

/** Eight petals and eight leaves: the cover rosette. */
function Rosette() {
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg viewBox="-32 -32 64 64" aria-hidden="true">
      <g fill="#e0b866">
        {angles.map((a) => (
          <path key={`p${a}`} d="M0 -12q8 -10 0 -19q-8 9 0 19z" transform={`rotate(${a})`} opacity=".6" />
        ))}
        {angles.map((a) => (
          <ellipse key={`e${a}`} rx="3.6" ry="8" cy="-8" transform={`rotate(${a})`} />
        ))}
        <circle r="4.5" fill="#7a1f2b" />
      </g>
    </svg>
  );
}

/**
 * The opening book (a port of the legacy intro script and its timings).
 * Skipped with the button, Enter or Escape. Not shown with reduced motion.
 */
export function BookIntro() {
  // Server: always render (no-JS and first paint). Client: only on a fresh page load.
  const [visible, setVisible] = useState(() => typeof window === "undefined" || !playedThisLoad);
  const introRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const frontRef = useRef<HTMLDivElement>(null);
  const leavesRef = useRef<(HTMLDivElement | null)[]>([]);
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const intro = introRef.current;
    const book = bookRef.current;
    const front = frontRef.current;
    if (!visible || !intro || !book || !front) return;
    playedThisLoad = true;
    intro.dataset.ready = ""; // listeners attached (tests wait for this)
    // Reduced motion: CSS already hides the intro (no flash); remove it, nothing to animate.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setVisible(false));
      return () => window.clearTimeout(id);
    }

    const timers: number[] = [];
    const frames: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const add = (phase: string) => intro.classList.add(styles[phase]);
    let gone = false;

    const finish = () => {
      if (gone) return;
      gone = true;
      timers.forEach(clearTimeout);
      add("out");
      window.setTimeout(() => setVisible(false), 1100);
    };
    finishRef.current = finish;

    // Stack the pages inside the closed book.
    const thickness = (book.offsetWidth || 300) * 0.2;
    const leaves = leavesRef.current.filter((l): l is HTMLDivElement => !!l);
    leaves.forEach((leaf, i) => {
      leaf.style.transform = `translateZ(${((thickness * (i + 1)) / (LEAVES + 1)).toFixed(1)}px) rotateY(0deg)`;
    });
    front.style.transform = `translateZ(${thickness}px) rotateY(0deg)`;

    frames.push(requestAnimationFrame(() => frames.push(requestAnimationFrame(() => add("p1")))));
    at(1900, () => add("p2"));
    at(3100, () => {
      add("p3");
      front.style.transform = "translateZ(.5px) rotateY(-180deg)";
    });
    let t = 3900;
    for (let k = 0; k < FLIPPED; k++) {
      const leaf = leaves[LEAVES - 1 - k];
      const z = (1 + ((k + 1) * thickness) / LEAVES).toFixed(1);
      at(t, () => {
        leaf.style.transitionDuration = `${0.7 + Math.random() * 0.35}s`;
        leaf.style.transform = `translateZ(${z}px) rotateY(-180deg)`;
      });
      t += 110 + Math.random() * 90;
    }
    at(4400, () => add("q"));
    at(t + 2300, () => add("zoom"));
    at(t + 2900, finish);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === "Escape") finish();
    };
    document.addEventListener("keydown", onKey);

    return () => {
      timers.forEach(clearTimeout);
      frames.forEach(cancelAnimationFrame);
      document.removeEventListener("keydown", onKey);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div ref={introRef} className={styles.intro} data-testid="intro">
      <div className={`${styles.ornament} ${styles.left}`} aria-hidden="true" />
      <div className={`${styles.ornament} ${styles.right}`} aria-hidden="true" />
      <div className={styles.quote} aria-hidden="true">
        <p className={styles.quoteArabic} lang="ar" dir="rtl">
          الطلاقة ثمرةُ القراءة المتصلة والممارسة اليومية
        </p>
        <p className={styles.quoteEnglish}>“Fluency is the fruit of steady reading and daily practice.”</p>
      </div>
      <div className={styles.scene} aria-hidden="true">
        <div ref={bookRef} className={styles.book}>
          <div className={`${styles.cover} ${styles.back}`} />
          <div className={styles.tail} />
          <div className={styles.leaves}>
            {Array.from({ length: LEAVES }, (_, i) => (
              <div
                key={i}
                className={styles.leaf}
                ref={(el) => {
                  leavesRef.current[i] = el;
                }}
              />
            ))}
          </div>
          <div ref={frontRef} className={`${styles.cover} ${styles.front}`}>
            <div className={`${styles.face} ${styles.outside}`}>
              <Rosette />
              <span>
                SCROLL
                <br />
                &amp; SPEAK
              </span>
            </div>
            <div className={`${styles.face} ${styles.inside}`} />
          </div>
          <div className={styles.tailFront} />
        </div>
      </div>
      <button type="button" className={styles.skip} onClick={() => finishRef.current()} aria-label="Skip the intro">
        Enter ›
      </button>
    </div>
  );
}
