"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  clamp01,
  easeInOutSine,
  faceShade,
  finishAt,
  lastPageLands,
  closeUpDepth,
  lerp,
  pagePose,
  STRIPS,
  TIMELINE,
  zoomAt,
} from "./book-pose";
import styles from "./intro.module.css";

/**
 * Set once the intro has run in this page load. A full page load starts the
 * module fresh (so the intro plays); coming back to the library from a
 * passage is a client navigation, so it does not play again.
 */
let playedThisLoad = false;

/** Set after the first full intro; later visits get the short cover (layout.tsx marks <html> before paint). */
export const INTRO_SEEN_KEY = "ss:intro-seen";
/**
 * The short intro ends when the cover's swing ends (animationend); this is
 * only a fallback in case that event never fires.
 */
const SHORT_FALLBACK_MS = 1500;

const PAGES = TIMELINE.pages;

/** Eight petals and eight leaves: the cover rosette, in gilt. */
function Rosette() {
  const angles = [0, 45, 90, 135, 180, 225, 270, 315];
  return (
    <svg viewBox="-32 -32 64 64" aria-hidden="true">
      <g fill="#d6b25e">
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

type Register = (depth: number, el: HTMLDivElement | null) => void;

/** One turning page: STRIPS nested strips, each hinged on the previous one. */
function Strips({ depth, register }: { depth: number; register: Register }) {
  const edge = depth === 0 ? styles.stripFirst : depth === STRIPS - 1 ? styles.stripLast : "";
  return (
    <div
      ref={(el) => register(depth, el)}
      className={`${styles.strip} ${edge}`}
      style={{ "--i": depth } as CSSProperties}
    >
      <div className={styles.face} />
      <div className={`${styles.face} ${styles.faceBack}`} />
      {depth < STRIPS - 1 && <Strips depth={depth + 1} register={register} />}
    </div>
  );
}

function PageBlock({ side, setRef }: { side: "left" | "right"; setRef: (el: HTMLDivElement | null) => void }) {
  return (
    <div ref={setRef} className={`${styles.block} ${side === "left" ? styles.blockLeft : ""}`}>
      <div className={styles.foreEdge} />
      <div className={styles.headEdge} />
      <div className={styles.tailEdge} />
      <div className={styles.pageFace} />
      <div className={styles.castShadow} />
    </div>
  );
}

/**
 * The opening book: it starts as a close-up of its pressed page edges filling
 * the screen, the camera pulls back, the book tips over, the cover swings open
 * and the pages curl over toward the reader, then the camera zooms into the page.
 * Played in full on the first visit; afterwards only the cover swings open.
 * Skipped with a tap anywhere, the button, Enter or Escape. Not shown with reduced motion.
 * Geometry and timing: ./book-pose.ts.
 */
export function BookIntro() {
  // Server: always render (no-JS and first paint). Client: only on a fresh page load.
  const [visible, setVisible] = useState(() => typeof window === "undefined" || !playedThisLoad);
  const introRef = useRef<HTMLDivElement>(null);
  const bookRef = useRef<HTMLDivElement>(null);
  const coverRef = useRef<HTMLDivElement>(null);
  const rightRef = useRef<HTMLDivElement | null>(null);
  const leftRef = useRef<HTMLDivElement | null>(null);
  const leavesRef = useRef<(HTMLDivElement | null)[]>([]);
  const stripsRef = useRef<(HTMLDivElement | null)[][]>(Array.from({ length: PAGES }, () => []));
  const finishRef = useRef<() => void>(() => {});

  useEffect(() => {
    const intro = introRef.current;
    const book = bookRef.current;
    const cover = coverRef.current;
    const right = rightRef.current;
    const left = leftRef.current;
    if (!visible || !intro || !book || !cover || !right || !left) return;
    playedThisLoad = true;
    intro.dataset.ready = ""; // listeners attached (tests wait for this)

    // Reduced motion: CSS already hides the intro (no flash); remove it, nothing to animate.
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setVisible(false));
      return () => window.clearTimeout(id);
    }

    // A returning reader: the cover swings open (CSS) and the library is there. Any key or tap ends it.
    if (document.documentElement.hasAttribute("data-intro-seen")) {
      const end = () => setVisible(false);
      finishRef.current = end;
      // The swing started at first paint; on a slow phone it may already be over by now.
      const swing = intro.querySelector<HTMLElement>("[data-cover]")?.getAnimations()[0];
      if (swing?.playState === "finished") {
        const id = window.setTimeout(end);
        return () => window.clearTimeout(id);
      }
      swing?.finished.then(end, () => {});
      const id = window.setTimeout(end, SHORT_FALLBACK_MS);
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === "Escape") end();
      };
      document.addEventListener("keydown", onKey);
      return () => {
        window.clearTimeout(id);
        document.removeEventListener("keydown", onKey);
      };
    }
    try {
      window.localStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // storage blocked: the full intro plays again next time
    }

    const timers: number[] = [];
    let frame = 0;
    let gone = false;
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const add = (phase: string) => intro.classList.add(styles[phase]);

    // Proportions: a 320px-wide book is about 3.5cm of paper thick.
    const width = book.offsetWidth || 300;
    const thickness = Math.round(width * 0.11);
    const perPage = (thickness * 0.5) / PAGES; // half the block moves left over the turned pages
    book.style.setProperty("--spine", `${thickness + 8}px`);
    book.style.setProperty("--K", String(STRIPS));
    // The opening close-up: the page edges fill this screen's height.
    book.style.setProperty("--closeZ", `${closeUpDepth(thickness, book.offsetHeight, window.innerHeight).toFixed(1)}px`);
    book.style.setProperty("--closeY", `${(thickness / 2).toFixed(1)}px`);

    const setThickness = (el: HTMLElement, t: number) => {
      el.style.setProperty("--t", `${t.toFixed(2)}px`);
      el.style.visibility = t < 0.5 ? "hidden" : "visible";
    };

    /** Everything that depends on time since the start, in one place. */
    const render = (elapsed: number) => {
      // Cover: a rigid board from closed (on top of the pages) to open (flat on the left).
      const c = clamp01((elapsed - TIMELINE.open) / TIMELINE.coverDuration);
      const coverAngle = -180 * easeInOutSine(c);
      const coverZ = lerp(thickness, 0, easeInOutSine(c));
      cover.style.transform = `translateZ(${coverZ.toFixed(2)}px) rotateY(${coverAngle.toFixed(2)}deg)`;
      cover.style.setProperty("--s", String(faceShade(coverAngle)));
      book.style.setProperty("--open", c.toFixed(3));

      // Pages: each leaves the right block, curls over and lands on the left block.
      let started = 0;
      let landed = 0;
      let castRight = 0;
      let castLeft = 0;
      for (let k = 0; k < PAGES; k++) {
        const p = (elapsed - (TIMELINE.firstPage + k * TIMELINE.pageEvery)) / TIMELINE.pageDuration;
        const leaf = leavesRef.current[k];
        const strips = stripsRef.current[k];
        if (p > 0) started += 1;
        if (p >= 1) landed += 1;
        const active = p > 0 && p < 1;
        leaf?.classList.toggle(styles.leafActive, active);
        if (!active || !leaf) continue;

        const pose = pagePose(p);
        const fromZ = thickness - perPage * (k + 1) + 0.6;
        const toZ = perPage * (k + 1) + 0.6;
        leaf.style.transform = `translateZ(${lerp(fromZ, toZ, easeInOutSine(p)).toFixed(2)}px)`;
        strips.forEach((strip, i) => {
          if (!strip) return;
          strip.style.transform = `rotateY(${pose.relative[i].toFixed(2)}deg)`;
          strip.style.setProperty("--s", String(pose.edgeShade[i][0]));
          strip.style.setProperty("--s2", String(pose.edgeShade[i][1]));
        });
        const lift = Math.sin(Math.PI * p);
        if (p < 0.5) castRight = Math.max(castRight, lift * 0.85);
        else castLeft = Math.max(castLeft, lift * 0.85);
      }
      setThickness(right, thickness - perPage * started);
      setThickness(left, perPage * landed);
      book.style.setProperty("--cast", castRight.toFixed(3));
      book.style.setProperty("--castLeft", castLeft.toFixed(3));
    };

    const start = performance.now();
    render(0);

    const finish = () => {
      if (gone) return;
      gone = true;
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
      add("out");
      window.setTimeout(() => setVisible(false), TIMELINE.fade);
    };
    finishRef.current = finish;

    // Camera phases (CSS transitions). The close-up of the page edges is the CSS start state.
    at(TIMELINE.pullBack, () => add("p1"));
    at(TIMELINE.tilt, () => add("p2"));
    at(TIMELINE.open, () => add("p3"));
    at(TIMELINE.firstPage, () => add("turning"));
    at(TIMELINE.quote, () => add("q"));
    at(zoomAt(), () => add("zoom"));
    at(finishAt(), finish);

    // Cover and pages: per frame, from the open until the last page lands.
    const tick = () => {
      const elapsed = performance.now() - start;
      render(elapsed);
      if (elapsed < lastPageLands() + 50 && !gone) frame = requestAnimationFrame(tick);
    };
    at(TIMELINE.open - 50, () => (frame = requestAnimationFrame(tick)));

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" || e.key === "Escape") finish();
    };
    document.addEventListener("keydown", onKey);

    return () => {
      timers.forEach(clearTimeout);
      cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    // A click or tap anywhere skips it, not only the button.
    <div ref={introRef} className={styles.intro} data-testid="intro" onClick={() => finishRef.current()}>
      <div className={styles.shortCover} data-cover aria-hidden="true">
        <Rosette />
        <span>
          SCROLL
          <br />
          &amp; SPEAK
        </span>
      </div>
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
          <div className={styles.ground} />
          <div className={`${styles.ground} ${styles.groundLeft}`} />
          <div className={styles.contact} />
          <div className={`${styles.contact} ${styles.contactLeft}`} />

          <div className={`${styles.board} ${styles.backBoard}`}>
            <div className={styles.edgeRight} />
            <div className={styles.edgeBottom} />
          </div>
          <div className={styles.spine} />
          <div className={styles.spineEnd} />
          <div className={styles.headband} />

          <PageBlock side="right" setRef={(el) => void (rightRef.current = el)} />
          <PageBlock side="left" setRef={(el) => void (leftRef.current = el)} />

          {Array.from({ length: PAGES }, (_, k) => (
            <div
              key={k}
              className={styles.leaf}
              ref={(el) => {
                leavesRef.current[k] = el;
              }}
            >
              <Strips
                depth={0}
                register={(depth, el) => {
                  stripsRef.current[k][depth] = el;
                }}
              />
            </div>
          ))}

          <div ref={coverRef} className={styles.cover}>
            <div className={styles.coverOutside}>
              <Rosette />
              <span>
                SCROLL
                <br />
                &amp; SPEAK
              </span>
            </div>
            <div className={styles.coverInside} />
            <div className={styles.edgeRight} />
            <div className={styles.edgeBottom} />
          </div>
        </div>
      </div>

      <button
        type="button"
        className={styles.skip}
        onClick={(e) => {
          e.stopPropagation();
          finishRef.current();
        }}
        aria-label="Enter: skip the intro"
      >
        Enter ›
      </button>
    </div>
  );
}
