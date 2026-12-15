"use client";

import { BookOpenIcon, FeatherIcon, HourglassIcon, RotateCcwIcon } from "lucide-react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type CSSProperties, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CHAPTER_ART, isTopicId, topicIconShapes, topics, type TopicId } from "@/content";
import { useGeneratePassage, type GenerateProblem, type Quota, type WritingPreview } from "@/hooks/useGeneratePassage";
import { LENGTHS } from "@/lib/ai/lengths";
import { keepPassage } from "@/lib/history";
import { choosePassage } from "@/lib/reading-session";
import type { PassageLength } from "@/lib/schemas/passage";

const LENGTH_LABELS: Record<PassageLength, string> = { short: "Short", standard: "Standard", long: "Long" };

const PROBLEMS: Record<Exclude<GenerateProblem, "daily_limit">, string> = {
  generation_failed: "The scribe couldn’t finish this passage. It didn’t count against your passages for today.",
  not_configured: "Writing new passages isn’t available right now. The library is always open.",
  invalid_request: "Something in the form wasn’t accepted. Check the angle and region, then try again.",
  network: "We couldn’t reach the scribe. Check your connection and try again.",
};

const field =
  "h-12 w-full rounded-lg border border-border bg-card px-4 font-serif text-lg placeholder:text-muted-foreground/70 focus-visible:border-gold focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/40";
const seal = "seal h-12 gap-2 rounded-full bg-primary px-6 font-heading text-[15px] tracking-wide text-primary-foreground hover:bg-primary hover:brightness-110";
const quiet = "h-12 gap-2 rounded-full px-6 font-heading text-[15px] tracking-wide";

function resetTime(resetAt?: string) {
  if (!resetAt) return "tomorrow";
  const time = new Date(resetAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  return `at ${time}`;
}

/**
 * /generate: topic, an optional cultural angle and region, and a length. No
 * level picker (decision 4). The passage opens in the same reader as the library.
 */
export function GenerateForm() {
  const router = useRouter();
  const params = useSearchParams();
  const fromLink = params.get("topic");
  const [topicId, setTopicId] = useState<TopicId>(fromLink && isTopicId(fromLink) ? fromLink : topics[0].id);
  const [subject, setSubject] = useState("");
  const [region, setRegion] = useState("");
  const [length, setLength] = useState<PassageLength>("standard");
  const { state, quota, generate, reset } = useGeneratePassage();

  const readCurated = () => {
    const id = choosePassage({ topicId, subtopicId: null });
    if (id) router.push(`/read/${id}`);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const passage = await generate({
      topicId,
      subject: subject.trim() || undefined,
      region: region.trim() || undefined,
      length,
    });
    if (passage) {
      keepPassage(passage);
      router.push(`/read/${passage.id}`);
    }
  };

  if (state.status === "writing") return <Writing preview={state.preview} />;

  const outOfPassages = (quota && quota.remaining <= 0) || (state.status === "error" && state.problem === "daily_limit");
  if (outOfPassages) {
    return (
      <LimitCard
        resetAt={state.status === "error" ? (state.resetAt ?? quota?.resetAt) : quota?.resetAt}
        onCurated={readCurated}
      />
    );
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-7" aria-describedby="quota-line">
      <QuotaLine quota={quota} />

      {state.status === "error" && (
        <div role="alert" className="flex flex-col gap-3 rounded-lg border border-burgundy/40 bg-burgundy/8 p-4 sm:flex-row sm:items-center">
          <p className="flex-1 text-[17px]">{PROBLEMS[state.problem as Exclude<GenerateProblem, "daily_limit">]}</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={readCurated} className={quiet}>
              <BookOpenIcon className="size-4" /> Read a curated passage instead
            </Button>
            {state.problem !== "not_configured" && (
              <Button type="button" variant="ghost" onClick={reset} className={quiet}>
                <RotateCcwIcon className="size-4" /> Try again
              </Button>
            )}
          </div>
        </div>
      )}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-3 font-heading text-lg font-semibold">Topic</legend>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,200px),1fr))] gap-3">
          {topics.map((topic) => (
            <label
              key={topic.id}
              style={{ "--c": topic.color } as CSSProperties}
              className="group/topic relative flex cursor-pointer items-center gap-3 overflow-hidden rounded-xl border border-border bg-card p-3 transition-all duration-200 hover:-translate-y-0.5 hover:border-gold has-checked:border-gold has-checked:shadow-[inset_0_0_0_1px_var(--gold),0_8px_20px_-14px_color-mix(in_srgb,var(--c)_55%,transparent)] has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="topic"
                value={topic.id}
                checked={topicId === topic.id}
                onChange={() => setTopicId(topic.id)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -right-2 -bottom-2 size-20 opacity-[0.14] transition-all duration-300 select-none group-hover/topic:scale-105 group-hover/topic:opacity-[0.24] group-has-checked/topic:opacity-[0.28]"
              >
                <Image
                  src={CHAPTER_ART[topic.id].src}
                  alt=""
                  fill
                  sizes="80px"
                  className="artwork-paper artwork-vignette object-contain"
                />
              </span>
              <span className="relative z-10 grid size-10 shrink-0 place-items-center rounded-full bg-(--c) text-leather-ink ring-1 ring-gold/40 ring-offset-1 ring-offset-card transition-transform duration-200 group-hover/topic:scale-105">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
                  {topicIconShapes[topic.id]}
                </svg>
              </span>
              <span className="relative z-10 font-heading text-[15px] leading-tight font-semibold">{topic.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-2">
          <span className="font-heading text-lg font-semibold">
            Cultural angle <span className="font-serif text-base font-normal text-muted-foreground italic">(optional)</span>
          </span>
          <input
            name="subject"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={120}
            placeholder="e.g. Tea ceremonies in Japan"
            className={field}
          />
        </label>
        <label className="flex flex-col gap-2">
          <span className="font-heading text-lg font-semibold">
            Region <span className="font-serif text-base font-normal text-muted-foreground italic">(optional)</span>
          </span>
          <input
            name="region"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            maxLength={60}
            placeholder="e.g. West Africa, the Levant"
            className={field}
          />
        </label>
      </div>

      <fieldset>
        <legend className="mb-3 font-heading text-lg font-semibold">Length</legend>
        <div className="flex flex-wrap gap-2.5">
          {(Object.keys(LENGTHS) as PassageLength[]).map((key) => (
            <label
              key={key}
              className="flex cursor-pointer items-baseline gap-2 rounded-full border border-border bg-card px-5 py-2.5 transition-colors hover:border-gold has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
            >
              <input
                type="radio"
                name="length"
                value={key}
                checked={length === key}
                onChange={() => setLength(key)}
                className="sr-only"
              />
              <span className="font-heading text-[15px] font-semibold">{LENGTH_LABELS[key]}</span>
              <span className="font-serif text-base italic opacity-80">≈ {LENGTHS[key].words} words</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" className={seal}>
          <FeatherIcon className="size-4" /> Write my passage
        </Button>
        <p className="max-w-[46ch] text-sm text-muted-foreground">
          Passages are written by AI (Google Gemini). Facts and translations can be wrong, so each one is labelled
          “AI-generated”.
        </p>
      </div>
    </form>
  );
}

function QuotaLine({ quota }: { quota: Quota | null }) {
  return (
    <p id="quota-line" className="flex items-center gap-2 font-serif text-lg text-muted-foreground italic">
      <HourglassIcon className="size-4 text-gold" aria-hidden="true" />
      {quota ? (
        <span>
          <b className="font-sans font-semibold text-foreground not-italic tabular-nums">{quota.remaining}</b> of{" "}
          {quota.limit} new passages left today
        </span>
      ) : (
        <span>Up to 10 new passages a day. The library is always unlimited.</span>
      )}
    </p>
  );
}

/** While the passage is written: the title and subject appear as soon as the model has them (Phase 8). */
function Writing({ preview }: { preview?: WritingPreview }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="page-frame flex flex-col gap-5 rounded-lg border border-border bg-card p-6 [--frame-bg:var(--card)] sm:p-8"
    >
      <p className="flex items-center gap-3 font-heading text-xl font-semibold text-primary">
        <FeatherIcon className="size-5 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
        The scribe is writing your passage…
      </p>
      {preview?.title && (
        <div className="flex flex-col gap-1 animate-in fade-in duration-500 motion-reduce:animate-none">
          <p className="font-serif text-[clamp(24px,3.4vw,32px)] leading-tight font-semibold">
            <span className="sr-only">Title: </span>
            {preview.title}
          </p>
          {preview.subject && (
            <p className="font-serif text-lg text-muted-foreground italic">
              <span className="sr-only">About: </span>
              {preview.subject}
            </p>
          )}
        </div>
      )}
      <div className="flex flex-col gap-3" aria-hidden="true">
        {!preview?.title && <Skeleton className="h-7 w-2/3 bg-muted" />}
        {[100, 96, 99, 92, 97, 60].map((w, i) => (
          <Skeleton key={i} className="h-4 bg-muted" style={{ width: `${w}%` }} />
        ))}
      </div>
      <p className="text-base text-muted-foreground">This usually takes 5 to 20 seconds.</p>
    </div>
  );
}

function LimitCard({ resetAt, onCurated }: { resetAt?: string; onCurated: () => void }) {
  return (
    <section
      aria-labelledby="limit-title"
      className="page-frame flex flex-col items-start gap-4 rounded-lg border border-border bg-card p-6 [--frame-bg:var(--card)] sm:p-8"
    >
      <h2 id="limit-title" className="font-heading text-2xl font-bold text-primary">
        Come back tomorrow, or read a curated passage
      </h2>
      <p className="font-serif text-lg text-muted-foreground italic">
        You’ve written all your new passages for today. More arrive {resetTime(resetAt)}. The library’s passages are
        always unlimited.
      </p>
      <Button onClick={onCurated} className={seal}>
        <BookOpenIcon className="size-4" /> Read a curated passage
      </Button>
    </section>
  );
}
