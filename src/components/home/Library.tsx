"use client";

import { useRouter } from "next/navigation";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { getPassages, topicIconShapes, topics, type TopicId } from "@/content";
import type { Selection } from "@/lib/picker";
import { choosePassage } from "@/lib/reading-session";
import styles from "./home.module.css";

type Topic = (typeof topics)[number];

const total = topics.reduce((n, t) => n + getPassages(t.id).length, 0);
const plural = (n: number) => `${n} paragraph${n === 1 ? "" : "s"}`;

/** "Surprise me", the topic medallions and the subtopic sheet. */
export function Library() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Topic | null>(null);
  const titleId = useId();

  // Close the sheet when Next.js hides this page (it stays alive in <Activity>).
  useLayoutEffect(() => {
    const d = dialog.current;
    return () => d?.close();
  }, []);

  const read = (selection: Selection) => {
    dialog.current?.close();
    const id = choosePassage(selection);
    if (id) router.push(`/read/${id}`);
  };

  const openSheet = (topic: Topic) => {
    setOpen(topic);
    dialog.current?.showModal();
  };

  const closeSheet = () => dialog.current?.close();

  const surprise = () => {
    const topic = topics[Math.floor(Math.random() * topics.length)];
    read({ topicId: topic.id, subtopicId: null });
  };

  return (
    <>
      <div className={styles.row}>
        <button type="button" className={`${styles.btn} ${styles.primary}`} onClick={surprise}>
          Surprise me
        </button>
        <span className={styles.note}>
          {total} paragraphs in {topics.length} topics
        </span>
      </div>

      <div className={styles.grid}>
        {topics.map((topic) => (
          <button
            key={topic.id}
            type="button"
            className={styles.card}
            style={{ "--c": topic.color } as CSSProperties}
            onClick={() => openSheet(topic)}
          >
            <span className={styles.icon}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {topicIconShapes[topic.id as TopicId]}
              </svg>
            </span>
            <b className={styles.cardName}>{topic.name}</b>
            <small className={styles.cardSubs}>{topic.subtopics.map((s) => s.name).join(" · ")}</small>
          </button>
        ))}
      </div>

      <dialog
        ref={dialog}
        className={styles.sheet}
        aria-labelledby={titleId}
        onClose={() => setOpen(null)}
        // Click on the backdrop (outside the panel) closes it, as in the legacy app.
        onClick={(e) => e.target === e.currentTarget && closeSheet()}
        style={open ? ({ "--c": open.color } as CSSProperties) : undefined}
      >
        {open && (
          <div className={styles.panel}>
            <div className={styles.sheetHead}>
              <h2 id={titleId} className={styles.sheetTitle}>
                {open.name}
              </h2>
              <button type="button" className={styles.close} aria-label="Close" onClick={closeSheet}>
                ×
              </button>
            </div>
            <div className={styles.subs}>
              <button
                type="button"
                className={styles.sub}
                autoFocus
                onClick={() => read({ topicId: open.id, subtopicId: null })}
              >
                Anything in {open.name}
                <span>{plural(getPassages(open.id).length)}</span>
              </button>
              {open.subtopics.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  className={styles.sub}
                  onClick={() => read({ topicId: open.id, subtopicId: s.id })}
                >
                  {s.name}
                  <span>{plural(getPassages(open.id, s.id).length)}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
