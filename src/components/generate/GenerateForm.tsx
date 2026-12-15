"use client";

import {
  BookOpenIcon,
  CheckIcon,
  CircleAlertIcon,
  FeatherIcon,
  HourglassIcon,
  LibraryIcon,
  RotateCcwIcon,
  SquareIcon,
  UsersIcon,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { getTopic, isTopicId, topicIconShapes, topics, type TopicId } from "@/content";
import {
  useGeneratePassage,
  type GenerateField,
  type GenerateProblem,
  type Quota,
  type WritingPreview,
} from "@/hooks/useGeneratePassage";
import { LENGTHS } from "@/lib/ai/lengths";
import { keepPassage } from "@/lib/history";
import { READERS_SUBTOPIC } from "@/lib/picker";
import { choosePassage } from "@/lib/reading-session";
import type { GenerateRequest, PassageLength } from "@/lib/schemas/passage";
import { useSharedLibrary } from "@/lib/shared-library";
import { cn } from "@/lib/utils";
import { IDEAS } from "./ideas";

const LENGTH_LABELS: Record<PassageLength, string> = { short: "Short", standard: "Standard", long: "Long" };
const SUBJECT_MAX = 120;
const REGION_MAX = 60;
/** Remembered between visits: the reader's last topic and length. */
const LAST_KEY = "ss:last-request";

const PROBLEMS: Record<Exclude<GenerateProblem, "daily_limit" | "not_configured">, string> = {
  generation_failed: "The scribe couldn’t finish this passage. It didn’t count against your passages for today.",
  invalid_request: "Part of the form wasn’t accepted. Check the marked field, then try again.",
  network: "We couldn’t reach the scribe. Check your connection and try again.",
};

const field =
  "h-12 w-full rounded-lg border border-border bg-card px-4 font-serif text-lg placeholder:text-muted-foreground focus-visible:border-primary aria-invalid:border-burgundy [&:dir(rtl)]:font-arabic";
const seal =
  "seal h-12 gap-2 rounded-full bg-primary px-6 font-heading text-[15px] tracking-wide text-primary-foreground hover:bg-primary hover:brightness-110";
const quiet = "h-auto min-h-12 gap-2 rounded-full px-6 py-2 font-heading text-[15px] tracking-wide whitespace-normal";
/** One "selected" look for every choice on the form: a primary border and tint (and a check on topics). */
const choice =
  "cursor-pointer rounded-lg border border-border bg-card transition-colors hover:border-gold-soft has-checked:border-primary has-checked:bg-primary/8 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring";

function readLast(): { topicId?: TopicId; length?: PassageLength } {
  try {
    const raw = JSON.parse(window.localStorage.getItem(LAST_KEY) ?? "{}");
    return {
      topicId: isTopicId(raw.topicId) ? raw.topicId : undefined,
      length: typeof raw.length === "string" && raw.length in LENGTHS ? (raw.length as PassageLength) : undefined,
    };
  } catch {
    return {};
  }
}

/** "at midnight", or "at 14:00 today / tomorrow": no AM/PM to puzzle over. */
export function resetPhrase(resetAt?: string, now = new Date()): string {
  if (!resetAt) return "tomorrow";
  const at = new Date(resetAt);
  if (at.getHours() === 0 && at.getMinutes() === 0) return "at midnight";
  const time = at.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  return `at ${time} ${at.toDateString() === now.toDateString() ? "today" : "tomorrow"}`;
}

/**
 * /generate: adding a passage to the library. A topic, optionally what it is
 * about and where, and a length; the scribe (Gemini) writes it, and it joins
 * the library for every reader (ADR-28). No level picker (decision 4).
 */
export function GenerateForm() {
  // A new address (e.g. "Write another like this" from this page) starts a fresh form with its values.
  const params = useSearchParams();
  return <Form key={params.toString()} />;
}

function Form() {
  const router = useRouter();
  const params = useSearchParams();
  const fromLink = params.get("topic");
  // Rendered on the client only (useSearchParams bails out of prerendering), so reading storage here is safe.
  const [last] = useState(() => (typeof window === "undefined" ? {} : readLast()));
  const [topicId, setTopicId] = useState<TopicId | null>(
    fromLink && isTopicId(fromLink) ? fromLink : (last.topicId ?? null),
  );
  const [subject, setSubject] = useState(() => (params.get("subject") ?? "").slice(0, SUBJECT_MAX));
  const [region, setRegion] = useState(() => (params.get("region") ?? "").slice(0, REGION_MAX));
  const [length, setLength] = useState<PassageLength>(last.length ?? "standard");
  const [needTopic, setNeedTopic] = useState(false);
  const [lastInput, setLastInput] = useState<GenerateRequest | null>(null);
  const { state, quota, generate, reset, cancel } = useGeneratePassage();
  const alertRef = useRef<HTMLDivElement>(null);
  const firstTopicRef = useRef<HTMLInputElement>(null);
  const shared = useSharedLibrary();

  const error = state.status === "error" ? state : null;
  const invalid = (name: GenerateField) => error?.problem === "invalid_request" && !!error.fields?.includes(name);

  // A problem is announced (role=alert) and gets focus, so keyboard users land on the way out.
  useEffect(() => {
    if (error && error.problem !== "daily_limit" && error.problem !== "not_configured") alertRef.current?.focus();
  }, [error]);

  const readCurated = () => {
    const topic = topicId ?? topics[Math.floor(Math.random() * topics.length)].id;
    const id = choosePassage({ topicId: topic, subtopicId: null });
    if (id) router.push(`/read/${id}`);
  };
  const readersTopics = [...new Set(shared.map((p) => p.topicId))];
  const readFromReaders = () => {
    const topic = readersTopics[Math.floor(Math.random() * readersTopics.length)];
    const id = topic ? choosePassage({ topicId: topic, subtopicId: READERS_SUBTOPIC }) : null;
    if (id) router.push(`/read/${id}`);
  };

  const send = async (input: GenerateRequest) => {
    setLastInput(input);
    try {
      window.localStorage.setItem(LAST_KEY, JSON.stringify({ topicId: input.topicId, length: input.length }));
    } catch {
      // storage blocked: nothing remembered
    }
    const passage = await generate(input);
    if (passage) {
      keepPassage(passage);
      router.push(`/read/${passage.id}`);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!topicId) {
      setNeedTopic(true);
      firstTopicRef.current?.focus();
      return;
    }
    void send({ topicId, subject: subject.trim() || undefined, region: region.trim() || undefined, length });
  };

  if (state.status === "writing" && lastInput) {
    return <Writing preview={state.preview} request={lastInput} quota={quota} onStop={cancel} />;
  }
  if (error?.problem === "not_configured") return <Resting onCurated={readCurated} />;

  const outOfPassages = (quota && quota.remaining <= 0) || error?.problem === "daily_limit";
  if (outOfPassages) {
    return (
      <LimitCard
        resetAt={error?.resetAt ?? quota?.resetAt}
        onCurated={readCurated}
        onReaders={readersTopics.length > 0 ? readFromReaders : undefined}
      />
    );
  }

  const ideas = topicId ? IDEAS[topicId] : IDEAS.lang;

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-7" aria-describedby="quota-line">
      <Lead>
        Choose a topic and, if you like, what it’s about and where in the world. The scribe writes a fresh passage in
        the library’s style, with words to learn and a question, and it joins the library for every reader.
      </Lead>
      <QuotaLine quota={quota} />

      {error && (
        <div
          ref={alertRef}
          role="alert"
          tabIndex={-1}
          className="flex flex-col gap-3 rounded-lg border border-burgundy/60 bg-burgundy/8 p-4 outline-none sm:flex-row sm:items-center dark:border-gold/60 dark:bg-gold/8"
        >
          <p className="flex flex-1 items-start gap-2.5 text-[17px] text-pretty">
            <CircleAlertIcon className="mt-0.5 size-5 shrink-0 text-burgundy dark:text-gold-soft" aria-hidden="true" />
            {PROBLEMS[error.problem as keyof typeof PROBLEMS]}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {lastInput && error.problem !== "invalid_request" && (
              <Button type="button" onClick={() => void send(lastInput)} className={cn(seal, "w-full sm:w-auto")}>
                <RotateCcwIcon className="size-4" aria-hidden="true" /> Try again
              </Button>
            )}
            <Button type="button" variant="outline" onClick={readCurated} className={cn(quiet, "w-full sm:w-auto")}>
              <BookOpenIcon className="size-4" aria-hidden="true" /> Read a library passage
            </Button>
            {error.problem === "invalid_request" && (
              <Button type="button" variant="ghost" onClick={reset} className={cn(quiet, "w-full sm:w-auto")}>
                Dismiss
              </Button>
            )}
          </div>
        </div>
      )}

      <fieldset className="flex flex-col gap-3" aria-describedby={needTopic && !topicId ? "topic-needed" : undefined}>
        <legend className="mb-3 font-heading text-lg font-semibold">Topic</legend>
        {needTopic && !topicId && (
          <p id="topic-needed" className="-mt-1 flex items-center gap-2 text-base font-semibold text-burgundy dark:text-gold-soft">
            <CircleAlertIcon className="size-4" aria-hidden="true" /> Choose a topic first.
          </p>
        )}
        <div className="grid grid-cols-2 gap-2.5 max-[359px]:grid-cols-1 sm:grid-cols-[repeat(auto-fill,minmax(200px,1fr))] sm:gap-3">
          {topics.map((topic, i) => (
            <label
              key={topic.id}
              style={{ "--c": topic.color } as CSSProperties}
              className={cn(choice, "group relative flex min-h-14 items-center gap-2.5 p-2.5 pr-7 sm:gap-3 sm:p-3 sm:pr-8")}
            >
              <input
                ref={i === 0 ? firstTopicRef : undefined}
                type="radio"
                name="topic"
                value={topic.id}
                checked={topicId === topic.id}
                onChange={() => {
                  setTopicId(topic.id);
                  setNeedTopic(false);
                }}
                className="sr-only"
              />
              <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--c) text-leather-ink sm:size-10">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5 fill-none stroke-current stroke-[1.6] [stroke-linecap:round] [stroke-linejoin:round]">
                  {topicIconShapes[topic.id]}
                </svg>
              </span>
              <span className="min-w-0 font-sans text-[15px] leading-tight font-semibold sm:text-base">{topic.name}</span>
              <span
                aria-hidden="true"
                className="absolute top-1.5 right-1.5 hidden size-5 place-items-center rounded-full bg-primary text-primary-foreground group-has-checked:grid"
              >
                <CheckIcon className="size-3.5" strokeWidth={3} />
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="What about?"
          hint="A custom, a place, a person or an idea. English or Arabic."
          name="subject"
          value={subject}
          onChange={setSubject}
          max={SUBJECT_MAX}
          placeholder="e.g. Tea ceremonies in Japan"
          invalid={invalid("subject")}
        >
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ideas">
            <span className="text-sm text-muted-foreground">Ideas:</span>
            {ideas.map((idea) => (
              <button
                key={idea}
                type="button"
                onClick={() => setSubject(idea)}
                className="min-h-9 rounded-full border border-border bg-card px-3 text-left text-sm hover:border-gold-soft"
              >
                {idea}
              </button>
            ))}
          </div>
        </TextField>
        <TextField
          label="Where in the world?"
          hint="A country, a city or a region."
          name="region"
          value={region}
          onChange={setRegion}
          max={REGION_MAX}
          placeholder="e.g. West Africa, the Levant"
          invalid={invalid("region")}
        />
      </div>

      <fieldset>
        <legend className="mb-3 font-heading text-lg font-semibold">Length</legend>
        <div className="flex flex-wrap gap-2.5">
          {(Object.keys(LENGTHS) as PassageLength[]).map((key) => (
            <label key={key} className={cn(choice, "flex items-baseline gap-2 rounded-full px-5 py-2.5")}>
              <input
                type="radio"
                name="length"
                value={key}
                checked={length === key}
                onChange={() => setLength(key)}
                className="sr-only"
              />
              <span className="font-heading text-[15px] font-semibold">{LENGTH_LABELS[key]}</span>
              <span className="font-serif text-base text-muted-foreground italic">≈ {LENGTHS[key].words} words</span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-base text-muted-foreground">
          You’ll get about {LENGTHS[length].words} words, three words to learn (with Arabic), and one question.
        </p>
      </fieldset>

      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card/60 p-4 sm:p-5">
        <p className="flex items-start gap-2.5 text-base text-pretty">
          <UsersIcon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
          <span>
            <b className="font-semibold">Your passage joins the library for every reader.</b> Please don’t include
            personal details, such as names or addresses.
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" className={seal}>
            <FeatherIcon className="size-4" aria-hidden="true" /> Write my passage
          </Button>
          <p className="max-w-[46ch] text-sm text-pretty text-muted-foreground">
            Written by AI (Google Gemini). Facts and translations can be wrong, so each passage is labelled
            “AI-generated”.
          </p>
        </div>
      </div>
    </form>
  );
}

function Lead({ children }: { children: ReactNode }) {
  return <p className="-mt-4 max-w-[62ch] font-sans text-lg text-pretty text-muted-foreground">{children}</p>;
}

function TextField({
  label,
  hint,
  name,
  value,
  onChange,
  max,
  placeholder,
  invalid,
  children,
}: {
  label: string;
  hint: string;
  name: string;
  value: string;
  onChange: (v: string) => void;
  max: number;
  placeholder: string;
  invalid?: boolean;
  children?: ReactNode;
}) {
  const id = `field-${name}`;
  const near = value.length >= max * 0.8; // a counter once the limit is close: nothing is cut off silently
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="font-heading text-lg font-semibold">
        {label} <span className="font-serif text-base font-normal text-muted-foreground italic">(optional)</span>
      </label>
      <input
        id={id}
        name={name}
        dir="auto"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={max}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={`${id}-hint${near ? ` ${id}-count` : ""}${invalid ? ` ${id}-error` : ""}`}
        className={field}
      />
      <p id={`${id}-hint`} className="flex justify-between gap-3 text-sm text-muted-foreground">
        <span>{hint}</span>
        {near && (
          <span id={`${id}-count`} className="shrink-0 tabular-nums">
            {value.length}/{max}
          </span>
        )}
      </p>
      {invalid && (
        <p id={`${id}-error`} className="text-sm font-semibold text-burgundy dark:text-gold-soft">
          This wasn’t accepted. Try fewer or simpler words.
        </p>
      )}
      {children}
    </div>
  );
}

function QuotaLine({ quota }: { quota: Quota | null }) {
  const last = quota?.remaining === 1;
  return (
    <div id="quota-line" className="flex flex-col gap-1">
      <p className={cn("flex items-center gap-2 font-serif text-lg italic", last ? "text-foreground" : "text-muted-foreground")}>
        <HourglassIcon className="size-4 text-gold" aria-hidden="true" />
        {quota ? (
          last ? (
            <span>
              <b className="font-sans font-semibold not-italic">Your last new passage for today</b>: make it count.
            </span>
          ) : (
            <span>
              <b className="font-sans font-semibold text-foreground not-italic tabular-nums">{quota.remaining}</b> of{" "}
              {quota.limit} new passages left today
            </span>
          )
        ) : (
          <span>Up to 10 new passages a day. The library is always unlimited.</span>
        )}
      </p>
      <p className="pl-6 text-sm text-muted-foreground">Counted per account, or per browser when you’re not signed in.</p>
    </div>
  );
}

const STILL_WRITING_MS = 12_000;
const ALMOST_MS = 25_000;

/**
 * While the passage is written: what was asked for, ruled lines inking in, the
 * title and subject as soon as the model has them, how long it may take, and a
 * way to stop. The lines are filled at once with reduced motion.
 */
function Writing({
  preview,
  request,
  quota,
  onStop,
}: {
  preview?: WritingPreview;
  request: GenerateRequest;
  quota: Quota | null;
  onStop: () => void;
}) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [phase, setPhase] = useState(0);
  const topic = getTopic(request.topicId);

  useEffect(() => {
    headingRef.current?.focus();
    const timers = [window.setTimeout(() => setPhase(1), STILL_WRITING_MS), window.setTimeout(() => setPhase(2), ALMOST_MS)];
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  const wait = ["This usually takes 5 to 20 seconds.", "Still writing: longer passages take a little more time.", "Almost there…"][phase];

  return (
    <section
      aria-labelledby="writing-title"
      className="page-frame flex flex-col gap-5 rounded-lg border border-border bg-card p-6 [--frame-bg:var(--card)] sm:p-8"
    >
      <h2
        id="writing-title"
        ref={headingRef}
        tabIndex={-1}
        className="flex items-center gap-3 font-heading text-xl font-semibold text-primary outline-none"
      >
        <FeatherIcon className="size-5 animate-pulse motion-reduce:animate-none" aria-hidden="true" />
        The scribe is writing your passage…
      </h2>
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-base text-muted-foreground">
        {topic && (
          <span className="flex items-center gap-1.5 font-semibold text-foreground">
            <span className="size-2.5 rounded-full" style={{ background: topic.color }} aria-hidden="true" />
            {topic.name}
          </span>
        )}
        {request.subject && <span dir="auto">· {request.subject}</span>}
        {request.region && <span dir="auto">· {request.region}</span>}
        <span>
          · {LENGTH_LABELS[request.length]} ≈ {LENGTHS[request.length].words} words
        </span>
      </p>

      <div role="status" aria-live="polite" className="flex flex-col gap-1">
        {preview?.title && (
          <>
            <p className="font-sans text-[clamp(24px,3.4vw,32px)] leading-tight font-semibold">
              <span className="sr-only">Title: </span>
              {preview.title}
            </p>
            {preview.subject && (
              <p className="font-serif text-lg text-muted-foreground italic">
                <span className="sr-only">About: </span>
                {preview.subject}
              </p>
            )}
          </>
        )}
        <p className="sr-only">{wait}</p>
      </div>

      {/* Ruled lines that ink in, one after another (visible in both themes). */}
      <div className="flex flex-col" aria-hidden="true">
        {[100, 94, 98, 90, 96, 58].map((w, i) => (
          <div key={i} className="h-8 border-b border-gold/40">
            <div
              className="ink-line mt-4 h-[3px] origin-left rounded-full bg-foreground/30"
              style={{ width: `${w}%`, animationDelay: `${i * 0.9}s` }}
            />
          </div>
        ))}
      </div>

      <p className="text-base text-muted-foreground" aria-hidden="true">
        {wait}
      </p>
      <p className="text-base text-pretty">
        {quota && <>Uses one of today’s {quota.limit} new passages ({quota.remaining} left). </>}
        When it’s finished, it joins the library for every reader.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" onClick={onStop} className={quiet}>
          <SquareIcon className="size-3.5 fill-current" aria-hidden="true" /> Stop writing
        </Button>
        <span className="text-sm text-muted-foreground">Stopping gives the passage back: it won’t count.</span>
      </div>
    </section>
  );
}

/** When writing isn't available (no API key): no form to fill in for nothing. */
function Resting({ onCurated }: { onCurated: () => void }) {
  return (
    <section
      aria-labelledby="resting-title"
      className="page-frame flex flex-col items-start gap-4 rounded-lg border border-border bg-card p-6 [--frame-bg:var(--card)] sm:p-8"
    >
      <h2 id="resting-title" className="font-heading text-2xl font-bold text-balance text-primary">
        The scribe is resting
      </h2>
      <p className="font-sans text-lg text-pretty text-muted-foreground">
        New passages can’t be written right now. The library is open as always.
      </p>
      <Button onClick={onCurated} className={cn(seal, "h-auto min-h-12 whitespace-normal")}>
        <BookOpenIcon className="size-4" aria-hidden="true" /> Read a library passage
      </Button>
    </section>
  );
}

function LimitCard({ resetAt, onCurated, onReaders }: { resetAt?: string; onCurated: () => void; onReaders?: () => void }) {
  return (
    <section
      aria-labelledby="limit-title"
      className="page-frame flex flex-col items-start gap-4 rounded-lg border border-border bg-card p-6 [--frame-bg:var(--card)] sm:p-8"
    >
      <h2 id="limit-title" className="font-heading text-2xl font-bold text-balance text-primary">
        That’s all the new passages for today
      </h2>
      <p className="font-sans text-lg text-pretty text-muted-foreground">
        More arrive {resetPhrase(resetAt)}. Every passage in the library is always free to read.
      </p>
      <div className="flex w-full flex-col gap-2.5 sm:w-auto sm:flex-row sm:flex-wrap">
        <Button onClick={onCurated} className={cn(seal, "h-auto min-h-12 w-full whitespace-normal sm:w-auto")}>
          <BookOpenIcon className="size-4" aria-hidden="true" /> Read a library passage
        </Button>
        {onReaders && (
          <Button variant="outline" onClick={onReaders} className={cn(quiet, "w-full sm:w-auto")}>
            <LibraryIcon className="size-4" aria-hidden="true" /> Read one other readers wrote
          </Button>
        )}
      </div>
    </section>
  );
}
