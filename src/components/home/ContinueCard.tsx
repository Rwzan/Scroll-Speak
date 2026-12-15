"use client";

import { BookOpenTextIcon, CircleHelpIcon, MicIcon, PlayIcon, ShuffleIcon, Volume2Icon } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { getTopic, ORNAMENT_ART } from "@/content";
import { lookUpPassage, useHistory, useMyPassages } from "@/lib/history";
import { continueReading } from "@/lib/progress";
import { requestResume } from "@/lib/reading-session";
import { cn } from "@/lib/utils";

const cardShell =
  "relative flex flex-col gap-4 overflow-hidden rounded-xl bg-[radial-gradient(120%_140%_at_20%_0%,var(--leather),var(--leather-deep)_70%)] p-5 text-leather-ink shadow-[inset_0_0_0_6px_var(--leather-rim),inset_0_0_0_7px_rgb(201_162_74/0.45),0_12px_32px_-20px_rgb(0_0_0/0.6)] transition-shadow duration-300 sm:p-7 dark:shadow-[inset_0_0_0_6px_var(--leather-rim),inset_0_0_0_7px_rgb(201_162_74/0.6),0_0_0_1px_rgb(201_162_74/0.25),0_22px_48px_-24px_rgb(0_0_0/0.9)]";

const seal =
  "seal h-12 gap-2 rounded-full bg-seal px-6 font-heading tracking-wide text-leather-ink [--primary:var(--seal)] transition-all duration-200 hover:bg-seal hover:brightness-110 hover:shadow-[0_0_20px_-4px_rgb(201_162_74/0.55)] active:scale-[0.98] disabled:opacity-80";

/** How a session goes, for someone who hasn't finished a passage yet. */
const STEPS = [
  { Icon: BookOpenTextIcon, text: "A passage scrolls up at your pace." },
  { Icon: MicIcon, text: "Read it aloud: “Check me” marks the words it hears." },
  { Icon: CircleHelpIcon, text: "Answer one question, and keep the new words." },
] as const;

function LeatherOrnament() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-2 h-52 w-52 -translate-y-1/2 opacity-[0.15] select-none sm:right-4 sm:h-60 sm:w-60"
    >
      <Image
        src={ORNAMENT_ART.rosetteMedallion}
        alt=""
        fill
        sizes="240px"
        className="artwork-dark [mask-image:radial-gradient(circle_at_50%_50%,#000_18%,transparent_68%)] object-contain"
      />
    </div>
  );
}

/**
 * The dark "leather" card at the top of the library: resume the passage left
 * mid-way, or start one. Before the first finished passage it also says, in
 * three lines and in Arabic, how a session goes.
 */
export function ContinueCard({ onSurprise, surprising }: { onSurprise: () => void; surprising: boolean }) {
  const router = useRouter();
  const history = useHistory();
  const [resuming, startResume] = useTransition();
  const current = continueReading(history);
  const mine = useMyPassages();
  const passage = current ? lookUpPassage(current.passageId, mine) : undefined;
  const topic = passage ? getTopic(passage.topicId) : undefined;
  const subtopic = topic?.subtopics.find((s) => s.id === passage?.subtopicId);
  const firstVisit = history.readings.length === 0;

  if (!current || !passage || !topic) {
    return (
      <motion.section
        aria-labelledby="start-title"
        initial={{ opacity: 0.94, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className={cardShell}
      >
        <LeatherOrnament />
        <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex flex-1 flex-col gap-2">
            <h2 id="start-title" className="font-sans text-[26px] leading-tight font-semibold text-balance text-leather-ink sm:text-[30px]">
              {firstVisit ? "Read a passage aloud, a few minutes a day" : "Ready for another passage?"}
            </h2>
            <p className="max-w-[60ch] font-serif text-[17px] text-leather-mute italic sm:text-lg">
              Choose one from the contents below, or let us pick one for you.
            </p>
          </div>
          <Button onClick={onSurprise} disabled={surprising} className={seal}>
            <ShuffleIcon className="size-4" aria-hidden="true" /> {surprising ? "Opening…" : "Surprise me"}
          </Button>
        </div>

        {firstVisit && (
          <div className="relative z-10 flex flex-col gap-2.5 border-t border-leather-line pt-4 sm:gap-3">
            <ol className="grid gap-x-6 gap-y-2.5 md:grid-cols-3">
              {STEPS.map(({ Icon, text }) => (
                <li key={text} className="flex items-start gap-2.5 text-[15px] leading-snug text-leather-ink sm:text-[16px]">
                  <Icon className="mt-0.5 size-[18px] shrink-0 text-gold-soft" aria-hidden="true" />
                  {text}
                </li>
              ))}
            </ol>
            <p lang="ar" dir="rtl" className="font-arabic text-[17px] leading-relaxed text-leather-mute sm:text-[19px]">
              تظهر الفقرة وتتحرك ببطء، اقرأها بصوت عالٍ، ثم أجب عن سؤال واحد واحفظ الكلمات الجديدة.
            </p>
            <p className="flex items-center gap-2 text-sm text-leather-mute max-sm:hidden">
              <Volume2Icon className="size-4 shrink-0" aria-hidden="true" /> Tap any word while reading to hear it.
            </p>
          </div>
        )}
      </motion.section>
    );
  }

  const percent = Math.round(current.progress * 100);
  const resume = () => {
    requestResume(passage.id, current.progress);
    startResume(() => router.push(`/read/${passage.id}`));
  };

  return (
    <motion.section
      aria-labelledby="continue-title"
      initial={{ opacity: 0.94, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn(cardShell, "sm:flex-row sm:items-center")}
    >
      <LeatherOrnament />
      <div className="relative z-10 flex flex-1 flex-col gap-2">
        <h2 id="continue-title" className="font-sans text-[30px] leading-tight font-semibold text-balance text-leather-ink">
          <span className="sr-only">Continue reading: </span>
          {passage.title}
        </h2>
        <p className="font-serif text-lg text-leather-mute italic">
          {topic.name}
          {subtopic && ` · ${subtopic.name}`}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-leather-line" aria-hidden="true">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${percent}%` }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="h-full rounded-full bg-linear-to-r from-burgundy to-gold"
            />
          </div>
          <span className="text-[15px] text-leather-mute tabular-nums">{percent}% read</span>
        </div>
      </div>
      <Button onClick={resume} disabled={resuming} className={cn(seal, "relative z-10")}>
        <PlayIcon className="size-4 fill-current" aria-hidden="true" /> {resuming ? "Opening…" : "Resume"}
      </Button>
    </motion.section>
  );
}
