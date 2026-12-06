# Scroll & Speak — Architecture (v2)

This document plans the migration of Scroll & Speak from one static `index.html` to a full-stack, AI-powered Next.js app. It is the plan to agree on **before** any code is written. Nothing here is built yet.

**Target stack:** Next.js (App Router) · TypeScript (strict) · Tailwind CSS · shadcn/ui · Vercel AI SDK (`ai`) · Google Gemini (`gemini-3.8-flash`) via `@ai-sdk/google` · Zod · Auth.js (optional sign-in) · Postgres + Drizzle ORM · Upstash Redis (quota) · Vitest + Playwright.

---

## 0. Starting point and guiding decisions

The current app (`index.html`, ~440 lines) contains five things that are mixed together:

| Concern | Today (in `index.html`) | Where it goes in v2 |
| --- | --- | --- |
| Content | `DATA` array of `{h, p, v}` passages, `IC` icons | `src/content/` (typed), plus AI generation |
| Teleprompter engine | `measure()`, `place()`, `tick()`, `countdown()`, global `let` state | Pure functions in `src/lib/teleprompter/` + a `useTeleprompter` hook |
| Speech output | `speak()` with `SpeechSynthesisUtterance` | `useSpeechSynthesis` hook |
| Speech input | `SpeechRecognition`, `markSaid()` | `useSpeechRecognition` hook + pure word matcher |
| UI and theme | Book intro, topic grid, sheet, stage, end screen, CSS | React components + Tailwind theme tokens |

These decisions shape the plan:

1. **One `Passage` type for everything.** Curated passages and AI-generated passages share one Zod schema. The teleprompter never needs to know where a passage came from.
2. **The API key stays on the server.** Gemini is called only from a Route Handler. The browser never sees `GOOGLE_GENERATIVE_AI_API_KEY`.
3. **The teleprompter is pure logic plus one hook.** Timing and position math become pure functions that can be unit tested. React renders the words once, and the animation loop writes `transform` directly through refs, as it does today. Re-rendering React 60 times a second would make the scrolling stutter.
4. **The curated library keeps working with AI turned off.** If the API fails, has no key, or hits a rate limit, users can still read the 32 existing passages.
5. **Static hosting is no longer enough.** An API route needs a server, so deployment moves from GitHub Pages to Vercel (see §6).
6. **Accounts are optional.** Everything works without signing in: reading, listening, Check me, and generating (10 per day). Signing in only adds things (history across devices, a personal library). No feature is locked behind sign-in, and no screen blocks the user to ask them to sign in (§4).

---

## 1. Folder structure

```text
scroll-speak/
├── ARCHITECTURE.md
├── README.md
├── .env.example                     # Every variable in §6, with empty values (GEMINI_MODEL=gemini-3.8-flash)
├── next.config.ts
├── drizzle.config.ts
├── drizzle/                         # Generated SQL migrations (committed)
├── (no tailwind.config: Tailwind 4 is configured in src/app/globals.css)
├── components.json                  # shadcn/ui config
├── vitest.config.mts
├── playwright.config.ts
├── legacy/
│   └── index.html                   # Original app, kept read-only for reference during migration
├── scripts/
│   └── migrate-legacy.ts            # One-time: legacy/index.html → src/content/* (npm run migrate:legacy)
│
├── public/                          # Static assets (favicon etc.)
│
├── src/
│   ├── auth.ts                      # Auth.js config: providers, Drizzle adapter, callbacks (§4)
│   ├── app/
│   │   ├── layout.tsx               # Fonts (next/font), ThemeProvider, SessionProvider, <Toaster/>
│   │   ├── page.tsx                 # Home: book intro + topic grid
│   │   ├── globals.css              # Tailwind layers + theme tokens (parchment / leather / ink)
│   │   ├── read/
│   │   │   └── [passageId]/page.tsx # Reading stage: curated slug or stored generated uuid
│   │   ├── generate/
│   │   │   └── page.tsx             # "Create a passage" form → reading stage
│   │   ├── signin/
│   │   │   └── page.tsx             # Sign-in page in the book style (Google, email link)
│   │   ├── account/
│   │   │   └── page.tsx             # History, library, scores, delete account (signed in only)
│   │   ├── actions/                 # Server actions; each reads the user from auth(), never from input
│   │   │   ├── history.ts           # recordReading, importLocalHistory
│   │   │   ├── library.ts           # savePassage, removePassage
│   │   │   └── account.ts           # deleteAccount
│   │   └── api/
│   │       ├── auth/
│   │       │   └── [...nextauth]/route.ts # Auth.js handlers
│   │       └── passages/
│   │           ├── generate/
│   │           │   └── route.ts     # POST: AI passage generation (§2)
│   │           └── quota/
│   │               └── route.ts     # GET: passages left today for this visitor or account
│   │
│   ├── components/
│   │   ├── ui/                      # shadcn/ui primitives (button, dialog, sheet, card, toggle-group, …)
│   │   ├── intro/
│   │   │   ├── BookIntro.tsx        # Opening-book animation (full page loads only; none with reduced motion)
│   │   │   └── intro.module.css
│   │   ├── home/
│   │   │   ├── Library.tsx          # "Surprise me", topic medallions, subtopic sheet (native <dialog>)
│   │   │   └── home.module.css      # Parchment page, ported from the legacy CSS
│   │   ├── generate/
│   │   │   └── GenerateForm.tsx     # Topic, cultural angle/region, length + "N of 10 left today"
│   │   ├── auth/
│   │   │   ├── UserMenu.tsx         # Header: "Sign in" button, or avatar menu when signed in
│   │   │   ├── SignInButtons.tsx
│   │   │   └── SaveNudge.tsx        # Small, dismissible "Sign in to save this" prompt
│   │   └── reader/
│   │       ├── reader.module.css    # Stage styles ported from the legacy CSS
│   │       ├── messages.ts          # Speech error and status messages
│   │       ├── ReaderStage.tsx      # Composition root for reading (§3)
│   │       ├── StageFallback.tsx    # Empty dark stage: Suspense fallback / App Shell
│   │       ├── Teleprompter.tsx     # Viewport, reading line, word spans
│   │       ├── ReaderControls.tsx   # Play/pause, restart, speed, listen, mic
│   │       ├── ProgressBar.tsx
│   │       ├── Countdown.tsx
│   │       ├── EndScreen.tsx        # Vocabulary cards + comprehension question
│   │       ├── VocabularyCard.tsx
│   │       └── ComprehensionCheck.tsx
│   │
│   ├── hooks/
│   │   ├── useTeleprompter.ts       # rAF loop, play state, measuring, keyboard
│   │   ├── useSpeechSynthesis.ts
│   │   ├── useSpeechRecognition.ts
│   │   ├── useReadingSpeed.ts       # WPM persisted to localStorage (`wpm` key, as today)
│   │   └── useGeneratePassage.ts    # Client fetch wrapper for the API route
│   │
│   ├── lib/
│   │   ├── schemas/
│   │   │   ├── passage.ts           # Zod: Passage, GeneratedPassage, VocabEntry, ComprehensionQuestion, GenerateRequest
│   │   │   └── topic.ts             # Topic and Subtopic types
│   │   ├── teleprompter/
│   │   │   ├── tokenize.ts          # paragraphs → tokens with global word indices
│   │   │   ├── timing.ts            # duration(wpm), progress → translateY
│   │   │   ├── lines.ts             # nearest-line lookup for highlighting
│   │   │   └── engine.ts            # TeleprompterEngine: rAF loop, writes to the DOM (framework-free)
│   │   ├── speech/
│   │   │   └── matchWords.ts        # matchWords (legacy markSaid) + SpokenWordTracker for interim results
│   │   ├── ai/
│   │   │   ├── model.ts             # google(GEMINI_MODEL); one place to swap models
│   │   │   ├── prompts.ts           # System + user prompt builders
│   │   │   └── validatePassage.ts   # Checks that run after generation (§2.5)
│   │   ├── picker.ts                # pickPassage (legacy no-repeat choose), poolFor, selectionFor
│   │   ├── reading-session.ts       # Tab session (sessionStorage): current selection + seen passages
│   │   ├── quota.ts                 # Daily limit: browser cookie, account and IP keys (§2.6, §4.4)
│   │   └── history.ts               # One API for history: localStorage when anonymous, server when signed in
│   │
│   ├── db/
│   │   ├── schema.ts                # Drizzle tables (§4.3)
│   │   └── index.ts                 # Postgres client (server only)
│   │
│   ├── content/
│   │   ├── index.ts                 # Public API: library, topics, getPassage, getPassages, getTopic
│   │   ├── topics.ts                # 8 topics: id, name, color, subtopics; TOPIC_IDS / TopicId
│   │   ├── topic-icons.tsx          # Icon shapes as JSX (inline SVG so CSS currentColor applies)
│   │   ├── library.ts               # 32 curated passages, typed as Passage
│   │   └── legacy-adapter.ts        # One-time {h,p,v} → Passage converter (deleted with legacy/)
│   │
│   └── types/
│       └── speech.d.ts              # webkitSpeechRecognition typings
│
└── tests/
    ├── unit/                        # Vitest: teleprompter math, matcher, schema, validators
    ├── api/                         # Route handler tests with a mocked model
    └── e2e/                         # Playwright: read flow, generate flow, keyboard, signed-in flow
```

**Conventions**

- Server-only code (`lib/ai/*`, `lib/quota.ts`, `db/*`, `auth.ts`) starts with `import "server-only"`. A client component that imports it then fails the build.
- Components that use browser APIs (`speechSynthesis`, `SpeechRecognition`, `ResizeObserver`, `localStorage`) are marked `"use client"`, and they touch those APIs only inside effects or event handlers so that server rendering works.
- Pages are Server Components by default. `ReaderStage` and everything below it is the client boundary.

---

## 2. API route: generating cultural reading passages

### 2.1 Endpoint

`POST /api/passages/generate` → `src/app/api/passages/generate/route.ts`

The response is **not streamed** in v1. The teleprompter has to measure the full text before it can work out line positions and duration, so a partial passage cannot start scrolling. One complete, validated JSON response is simpler and makes the reader behave predictably. While waiting, the UI shows a skeleton "the scribe is writing…" state. Streaming a preview with `streamObject` is an optional later improvement (Phase 8).

### 2.2 Shared schema (`src/lib/schemas/passage.ts`)

> Outline from planning. The implemented schema (Phase 1) is [`src/lib/schemas/passage.ts`](src/lib/schemas/passage.ts), which is the source of truth. It differs in one way: fields the curated library lacks are optional in `Passage` and required in `GeneratedPassage`. See the note after the length table.

```ts
import { z } from "zod";

export const VocabEntry = z.object({
  term: z.string().min(1).describe("Word or short phrase exactly as it appears in the passage"),
  definition: z.string().min(1).describe("Simple English definition for a learner"),
  arabic: z.string().min(1).describe("Arabic translation"),
  partOfSpeech: z.enum(["noun", "verb", "adjective", "adverb", "phrase", "other"]),
  example: z.string().optional().describe("Short example sentence that is not from the passage"),
});

export const ComprehensionQuestion = z.object({
  question: z.string().min(1),
  options: z.array(z.string().min(1)).length(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string().min(1).describe("Why the answer is correct, citing the passage"),
});

export const Passage = z.object({
  id: z.string(),                          // slug for curated passages, uuid for generated ones
  title: z.string().min(1).max(90),
  subject: z.string().min(1).describe("Cultural subject, e.g. 'Tea ceremonies in Japan'"),
  topicId: z.string(),                     // links to content/topics.ts
  paragraphs: z.array(z.string().min(1)).min(1).max(3),
  vocabulary: z.array(VocabEntry).min(3).max(5),
  comprehensionQuestion: ComprehensionQuestion,
  source: z.enum(["curated", "ai"]),
});
export type Passage = z.infer<typeof Passage>;

// The part the model fills in: no server-owned fields.
export const GeneratedPassage = Passage.omit({ id: true, source: true, topicId: true });

export const GenerateRequest = z.object({
  topicId: z.string(),
  subject: z.string().max(120).optional(),   // free-text cultural angle, optional
  region: z.string().max(60).optional(),     // e.g. "West Africa", "Levant"
  length: z.enum(["short", "standard", "long"]).default("standard"),
});
```

**No English levels.** The curated passages are already pitched at a natural, easy-to-follow level, and they are fun to read. A level picker would add clutter to the form and complexity to the prompt for little gain. Generation keeps that same register and is steered only by **topic, cultural angle and length**.

**Lengths** are set from the existing library (32 passages, 71–100 words each, about 80 on average, one paragraph each):

| `length` | Target words | Paragraphs | Vocabulary items |
| --- | --- | --- | --- |
| `short` | ≈ 60 | 1 | 3 |
| `standard` (default) | ≈ 85 | 1 | 3, as today |
| `long` | ≈ 140 | 2 | 4–5 |

**Arabic translations** are generated by the model for every vocabulary item. This is fine because generated passages are already labelled "AI-generated" (§2.6).

For curated passages, `legacy-adapter.ts` maps `{h, p, v}` to `{ title: h, paragraphs: [p], vocabulary: v.map(...) }`, with a slug `id` from the title and a `subtopicId`. The curated passages have no `subject`, `partOfSpeech` or comprehension question yet, so those fields are optional in `Passage`. `GeneratedPassage` (the model's output schema) makes them required. Questions for the curated set are written or drafted and reviewed in Phase 6.

### 2.3 Route handler (outline)

```ts
// src/app/api/passages/generate/route.ts
import "server-only";
import { generateObject } from "ai";
import { model } from "@/lib/ai/model";
import { buildPrompt, SYSTEM_PROMPT } from "@/lib/ai/prompts";
import { validatePassage } from "@/lib/ai/validatePassage";
import { GenerateRequest, GeneratedPassage } from "@/lib/schemas/passage";
import { reserveQuota, refundQuota, quotaHeaders } from "@/lib/quota";

export const maxDuration = 30;

export async function POST(req: Request) {
  const parsed = GenerateRequest.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "invalid_request", issues: parsed.error.issues }, { status: 400 });
  const input = parsed.data;

  // Daily quota (§2.6): reserve 1 before calling the model, refund it if generation fails.
  const quota = await reserveQuota(req);
  if (!quota.ok) return Response.json({ error: "daily_limit", resetAt: quota.resetAt }, { status: 429, headers: quotaHeaders(quota) });

  const result = await generate(input);
  if (!result.ok) {
    await refundQuota(quota);
    return Response.json({ error: result.error }, { status: 502 });
  }
  return Response.json(result.passage, { headers: quotaHeaders(quota) }); // includes Set-Cookie for new visitors
}

async function generate(input: GenerateRequest) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { object } = await generateObject({
        model,
        schema: GeneratedPassage,
        system: SYSTEM_PROMPT,
        prompt: buildPrompt(input),
        temperature: 0.8,
      });
      const problems = validatePassage(object, input);
      if (problems.length === 0) {
        return { ok: true, passage: { ...object, id: crypto.randomUUID(), source: "ai", topicId: input.topicId } } as const;
      }
      // otherwise fall through and retry once
    } catch {
      if (attempt === 1) return { ok: false, error: "generation_failed" } as const;
    }
  }
  return { ok: false, error: "generation_invalid" } as const;
}
```

A second small route, `GET /api/passages/quota`, returns `{ remaining, limit, resetAt }` so the form can show "7 of 10 left today" before the user generates anything.

> **AI SDK version note:** `generateObject` is the AI SDK v4/v5 API. Newer majors move structured output to `generateText({ output: Output.object({ schema }) })`. Pin the `ai` version in Phase 0 and use whichever form that version documents. The route's shape does not change.

`src/lib/ai/model.ts`:

```ts
import "server-only";
import { google } from "@ai-sdk/google";               // reads GOOGLE_GENERATIVE_AI_API_KEY
export const model = google(process.env.GEMINI_MODEL ?? "gemini-3.8-flash");
```

The project uses **`gemini-3.8-flash`**. The ID can still be overridden with `GEMINI_MODEL`, so you can try another Gemini model without changing code.

### 2.4 Prompt design (`src/lib/ai/prompts.ts`)

The system prompt sets out these rules:

- **Audience and tone:** Arabic-speaking English learners. Match the curated library: a natural, everyday level, short clear sentences, one surprising or delightful fact, and a warm, curious voice. There is no level setting. Two or three curated passages from the same topic are included in the prompt as style examples (few-shot), so the model copies the house style instead of following a long list of rules.
- **Cultural accuracy and respect:** describe practices from the point of view of the people who keep them. Avoid stereotypes, exoticising language, and generalisations about whole nations or religions. Prefer specific, verifiable facts (places, dates, named traditions) and avoid invented statistics. If unsure, write less and say less.
- **Read-aloud quality:** clear sentence boundaries, no lists, headings, markdown, emoji or HTML, and no parentheses that are awkward to read aloud.
- **Vocabulary:** pick words a learner would find useful and slightly new. Each `term` must appear **verbatim** in the paragraphs. Give a simple English definition and a natural Arabic translation (Modern Standard Arabic, the meaning in context, not a word-for-word gloss).
- **Question:** has exactly one correct option, can be answered from the passage alone, and has plausible distractors.

The user prompt fills in topic name, subtopics, `subject`, `region`, and the target words, paragraphs and vocabulary count for the chosen `length`. If `subject` is empty, the model chooses an angle within the topic and is told to avoid the titles already in the library.

### 2.5 Checks after generation (`validatePassage.ts`)

A response can match the schema and still be unusable in the reader. These checks catch that, and the route retries once if any fail:

| Check | Reason |
| --- | --- |
| Total word count within ±25% of the target | Keeps scroll duration and mobile fit predictable |
| Every `vocabulary[].term` appears in the text (case-insensitive) | Vocabulary cards point to real words, and later highlighting works |
| No `<`, `>`, markdown markers (`#`, `*`, `` ` ``) | Text goes straight into word spans and speech synthesis |
| Four distinct options, and `answerIndex` points to one of them | Avoids broken quizzes |
| Paragraphs of 15 words or more | Rejects fragments |

### 2.6 Errors, limits and safety

- **400** for a request that fails validation, **429** when the daily limit is reached, **502** when generation fails or stays invalid. The client shows a shadcn toast and offers "Read a curated passage instead".

**Daily quota: 10 passages per day, with or without an account (`src/lib/quota.ts`)**

- **Who counts as a visitor:** every browser gets an anonymous ID on its first visit, in an `httpOnly`, `SameSite=Lax`, `Secure` cookie (`ss_vid`, a random UUID, valid for 1 year). The browser key is `quota:vid:{vid}:{date}`. Signed-in users also have an account key. §4.4 explains how the keys work together.
- **Backstop per IP:** clearing cookies resets the cookie count, so a second key, `quota:ip:{hashed IP}:{date}`, allows **30** per day. That is high enough for a shared school or home network and still stops a script. IPs are stored only as a salted hash.
- **What counts:** only passages that are delivered. The route reserves one unit (an atomic `INCR`) before calling Gemini and refunds it (`DECR`) on a 502, so a failed generation does not use up the user's allowance. Invalid requests (400) never reach the counter.
- **When it resets:** at midnight in a fixed timezone, `QUOTA_TZ`, default `Asia/Riyadh`. "Per day" then means the same thing to everyone, and `resetAt` can be shown as "resets at midnight". Keys expire after 48 hours.
- **Storage:** Upstash Redis (or Vercel KV) in production, because serverless instances do not share memory. A `Map` in memory is used in development and tests.
- **Headers:** `X-Quota-Limit`, `X-Quota-Remaining`, `X-Quota-Reset` on every response.
- **UI:** the generate form shows the remaining count. When it reaches 0, the button turns into a "Come back tomorrow, or read a curated passage" card. The 32 curated passages are always unlimited.
- **Limits of this approach:** an anonymous user who is determined to get more can clear cookies, and the IP backstop caps what that costs. Sign-in stays optional, so the limit is a way to **control cost**, not a strict per-person guarantee.
- **Configuration:** `QUOTA_DAILY_LIMIT=10` and `QUOTA_IP_DAILY_LIMIT=30` as environment variables, so you can change them without deploying new code.
- Free-text `subject` and `region` are length-capped and inserted into the prompt as quoted data, never as instructions.
- Gemini's safety settings stay at their defaults. A blocked response is treated the same as a failed generation.
- Generated passages are labelled **"AI-generated"** in the reader and end screen, because cultural facts can be wrong.

---

## 3. Integrating the teleprompter UI

The aim is to keep the current reading experience exactly as it is (countdown, reading line, word highlighting, tap a word to hear it, Listen, Check me, speed presets, keyboard shortcuts) while splitting today's global-state script into testable parts.

### 3.1 Layers

```text
ReaderStage (client, composition root, owns `passage`)
 ├─ useTeleprompter(passage, wpm) ──► { viewportRef, textRef, state, play, pause, restart, seek }
 ├─ useSpeechSynthesis()          ──► { speak(text, rate), cancel, speaking, supported }
 ├─ useSpeechRecognition(tokens)  ──► { start, stop, listening, saidIndices, error, supported }
 ├─ useReadingSpeed()             ──► [wpm, setWpm]   (localStorage "wpm")
 │
 ├─ <Teleprompter tokens viewportRef textRef saidIndices onWordTap />
 ├─ <ReaderControls state wpm … />
 ├─ <ProgressBar />        (progress written through a ref, not React state)
 ├─ <Countdown />
 └─ <EndScreen passage />  (vocabulary + ComprehensionCheck)
```

### 3.2 Pure logic (`src/lib/teleprompter/`)

These are today's formulas moved out of the closures:

```ts
tokenize(paragraphs: string[]): Token[]
// Token = { index, text, normalized, paragraph, isParagraphStart }
// Indices are global across paragraphs, so highlighting and speech matching use one index space.

durationMs(wordCount: number, wpm: number): number      // words / wpm * 60_000
offsetAt(progress: number, y0: number, dist: number)    // y0 - dist * progress
nearestLine(lineTops: number[], centerY: number): number
rescaleElapsed(elapsed, oldDur, newDur)                 // keeps position when the speed changes
```

All of these get Vitest unit tests. This is where regressions show up when people change the speed or the layout.

### 3.3 `useTeleprompter`: how it stays smooth in React

- **Render once.** `<Teleprompter>` renders each token as `<span data-i={index}>`, with paragraph breaks between groups. It re-renders only when the passage or `saidIndices` changes.
- **Animate through refs.** The `requestAnimationFrame` loop keeps `elapsed`, `lastTs` and `rafId` in `useRef` and writes `textRef.current.style.transform` and the progress bar width directly. React state changes only for coarse events: `status` (`idle | countdown | playing | paused | ended`) and the current line index.
- **Measure** span `offsetTop`s and the reading-line position (42% of viewport height, as today) on mount, on font load (`document.fonts.ready`), and through a `ResizeObserver`. Call `rescaleElapsed` when the speed changes.
- **Line highlighting** sets `data-state="done" | "now" | "ahead"` on each word span, and only when the current line changes. This avoids re-rendering hundreds of spans.
- **The engine** (`lib/teleprompter/engine.ts`) is a small class with `measure`, `place`, `play`, `pause`, `reset` and `setWpm`, ported from the legacy functions. `useTeleprompter` creates it in an effect and connects it to React state.
- **Clean up.** Cancel the rAF loop and timers, call `speechSynthesis.cancel()` and stop recognition on unmount and on route change. This replaces today's `stopAll()`.
- **Keyboard:** `Space`, `R` and `Escape` are registered in the hook while the stage is mounted.
- **Reduced motion:** `prefers-reduced-motion` turns off the word colour transition. The 3-2-1 countdown and the scrolling stay, as in the legacy app: they are timing the user controls, not decorative motion.
- **Route and instant navigation:** `/read/[passageId]` reads `params` inside `<Suspense>` with `StageFallback` as the fallback. That is what this Next.js version's instant-navigation check expects, and every passage link shares one App Shell (the empty dark stage). `generateStaticParams` prerenders all curated passages, so a page load gets the full passage in the HTML. An unknown id renders the 404 page. Because the response is streamed, the HTTP status is 200 and Next.js adds `noindex`.

### 3.4 Speech hooks

- `useSpeechSynthesis` picks an `en-US` voice once `voiceschanged` fires, and exposes `supported`. Tapping a word pauses the teleprompter and speaks the cleaned token at rate 0.8, as today.
- `useSpeechRecognition` wraps `SpeechRecognition` / `webkitSpeechRecognition` and passes transcripts to `matchWords(tokens, pointer, heard)`. This is today's `markSaid` (look ahead 6 words from the pointer), moved into a pure function with tests. It reports problems (`unsupported`, `blocked`, `no-microphone`, `network`, `unavailable`) that the UI shows as toasts. The rest of the reader keeps working when recognition is unavailable.
- **Interim results:** with `interimResults` on, the browser re-sends a growing transcript ("on" → "on venus" → …). The legacy app matched the whole transcript each time, so words it had already matched were searched for again further ahead and could underline the wrong word (e.g. the second "a"). `SpokenWordTracker` remembers how many words of each result it has used. It holds back the last word of an interim result, which often still changes, and uses everything in a final one.
- **Marks on the page:** like the engine's highlighting, recognised words get `data-said` set directly on their spans, so the text block does not re-render. Restart (button or R) cancels speech, clears the marks and resets matching, as the legacy `stopAll()` did. Leaving the reader stops speech and recognition (hook clean-up).
- **Toasts** (shadcn Sonner) appear top-center, below the reader's top bar, with the legacy parchment look. At the bottom they covered the Play/Pause button for 4 seconds, which an end-to-end test now guards against on desktop and mobile.

### 3.5 Where AI passages enter

```text
/generate  ─ GenerateForm ─► useGeneratePassage() ─► POST /api/passages/generate
                                   │
                                   ▼ Passage (validated again on the client with Passage.parse)
                          <ReaderStage passage={…} />   ← the same component /read/[id] uses
```

Until Phase 7, generated passages are kept in `sessionStorage`, so that refreshing or using Next or the browser's Back does not trigger another generation. From Phase 7 every generated passage is stored in Postgres, whether or not the user is signed in, and `/read/[uuid]` works after a refresh and as a link to share.

### 3.6 Styling

- The current parchment, leather and ink look becomes CSS variables in `globals.css`, mapped into the Tailwind theme. shadcn/ui components use those tokens, so dialogs and sheets look like part of the book and not like the default shadcn style.
- The per-topic colour (`--c` today) becomes a CSS variable set on `ReaderStage` and the topic cards.
- Light and dark follow the system setting through CSS `light-dark()`, as in the legacy app (it had no theme switch). The palette lives in `globals.css` as `--ss-*` variables, and the shadcn tokens (`--background`, `--primary`, …) are mapped onto it. `next-themes` is not used.
- **Pages stay alive after navigation.** With Cache Components, Next.js hides visited pages in React's `<Activity>` instead of unmounting them (up to 3). Effects clean up (the engine, speech and recognition stop), but state and DOM survive. The reader resets its state in `useLayoutEffect` clean-ups (status, countdown, end screen, Listen, "Check me" marks), so a passage you come back to with the browser's Back starts fresh. The subtopic sheet closes the same way. IDs use `useId`, because several reader pages can be in the DOM at once.
- Fonts load through `next/font/google`, which hosts them on your own domain. This also removes today's direct request to Google Fonts (see README's privacy section).

---

## 4. Accounts (optional sign-in)

**Rule:** signing in only adds features, it never takes any away. An anonymous visitor can do everything in §2 and §3. Sign-in is offered quietly, through a button in the header and a small dismissible prompt, and never as a screen the user has to get past.

### 4.1 What an account adds

| | Anonymous | Signed in |
| --- | --- | --- |
| Curated passages, reader, speech | ✔ | ✔ |
| Generating passages | 10 per day, per browser | 10 per day, per account, shared by all of the user's devices |
| Reading history and quiz scores | This browser only (`localStorage`) | Kept on the server, on every device |
| Generated passages | Readable through their link | Also saved in **My library** |
| Reading speed (WPM) | This browser | Same on every device |

Signed-in users get the same 10 per day, as decided. If you later want a reason to sign in beyond saving, add `QUOTA_DAILY_LIMIT_USER`. The code reads it already, and its default is the same as `QUOTA_DAILY_LIMIT`.

### 4.2 Stack

- **Auth.js v5 (`next-auth`)** runs inside the Next.js app, is open source, has no per-user pricing, and keeps user data in our own database through the Drizzle adapter. Two alternatives were considered: Clerk (faster to set up and has hosted screens, but it is paid as the user count grows and user data lives with the vendor), and Supabase Auth (a good choice only if the whole app moves to Supabase).
- **Sign-in methods:**
  1. **Google**, for one-tap sign-in. It asks only for the `openid email profile` scopes.
  2. **An email link** (magic link sent through Resend), for users without Google.
  
  There are no passwords, so there is nothing to hash, leak or reset.
- **Sessions** are stored in the database, so signing out or deleting an account takes effect at once. No route needs middleware. `/account` and the server actions check `auth()` themselves.
- **Database:** Postgres (Neon through the Vercel Marketplace) with Drizzle ORM. Migrations are generated by `drizzle-kit` and committed in `drizzle/`.
- **Quota counters stay in Redis** (§2.6). They are short-lived and get a lot of writes, so Postgres is the wrong place for them.

### 4.3 Data model (`src/db/schema.ts`, outline)

```text
users, accounts, sessions, verificationTokens    ← standard Auth.js adapter tables

passages        id uuid PK · ownerId → users (nullable: anonymous) · topicId · data jsonb · createdAt
readings        id · userId → users · passageId text · completedAt · wpm · quizCorrect bool?
saved_passages  userId → users · passageId text · savedAt          PK (userId, passageId)
user_prefs      userId PK → users · wpm
```

- `passages.data` stores the full `Passage` JSON and is checked with the **same Zod schema** when it is written and when it is read. Zod stays the single definition of a passage, and its fields are not copied into SQL columns.
- `passageId` is text, so it can point to a curated slug or a generated UUID.
- Every user table uses `ON DELETE CASCADE` from `users`, so deleting an account removes all of that user's data. Passages the user generated stay readable through their link, with `ownerId` set to null.

### 4.4 Quota when accounts exist

Each generation **increments every key that applies** to the request, and it is allowed only if **all** of them are below their limits:

| Key | When it applies | Limit |
| --- | --- | --- |
| `quota:vid:{vid}:{date}` | Always (every browser has the cookie) | 10 |
| `quota:user:{userId}:{date}` | When signed in | 10 |
| `quota:ip:{hash}:{date}` | Always | 30 |

- **Signing out does not give a fresh 10.** The browser key already includes what was used while signed in.
- **Two devices share one account's 10.** The account key counts the usage from both.
- **Signing in partway through the day:** on the first signed-in request from a browser each day, what that browser used anonymously is added to the account key once. A `merged:{vid}:{date}` flag stops it being added twice. For example, 6 anonymous passages followed by signing in leaves 4 for the rest of the day.
- This is meant to be close enough to keep costs under control, not a perfect accounting. Edge cases, such as signing out and back in on the same day, are allowed to be a little generous.

### 4.5 Moving anonymous data into the account

On the first sign-in, `lib/history.ts` sends this browser's `localStorage` history (readings, saved items, WPM) to the `importLocalHistory` server action.

- **Validation:** the data is checked with Zod and capped at 500 rows.
- **Duplicates:** rows are de-duplicated on `(userId, passageId, completedAt)`.
- **Clean-up:** after a successful import, the imported items are removed from `localStorage`.
- **Passages generated anonymously** are added to the user's **My library** (`saved_passages`). Their `ownerId` does not change, so knowing a passage's link never gives anyone ownership of it.

After that, `lib/history.ts` writes to the server while the user is signed in and to `localStorage` when they are not. Components call the same functions in both cases.

### 4.6 UI

- **Header:** `UserMenu` shows a "Sign in" button. When signed in, it shows an avatar menu with *My library*, *History* and *Sign out*.
- **`/signin`:** styled like the book (parchment card), with "Continue with Google" and "Email me a sign-in link". There is also a clear **"Continue without an account"** link back to where the user came from.
- **`SaveNudge`:** shown on the end screen of a generated passage, for anonymous users only: "Sign in to save this to your library." It can be dismissed and appears at most once per session.
- **`/account`:** reading history, saved passages and quiz scores, plus **"Delete my account and data"** with a confirmation step.

### 4.7 Security and privacy

- **What is stored from Google:** only name, email and avatar.
- **Secrets:** `AUTH_SECRET` signs sessions. Auth.js handles CSRF on its own routes.
- **Server actions** take the `userId` **only from `auth()`**, never from what the client sends. Every query is filtered by that ID.
- **Tests:** a test checks that one user can never read or change another user's history or library.
- **Playwright:** signs in through a test-only credentials provider that is enabled when `AUTH_TEST_MODE=1`. The build fails if that flag is set in production.
- **Privacy page:** the README privacy section and a short `/privacy` page explain what is stored and how to delete it.

---

## 5. Phased roadmap

Each phase ends with something that can be checked on its own. Don't start the next phase until the current phase's **Done when** list is green.

### Phase 0: Scaffold
- `create-next-app` (TypeScript, App Router, Tailwind, ESLint, `src/`). Initialise shadcn/ui. Add Zod, Vitest and Playwright.
- Move `index.html` to `legacy/`. Add `.env.example`. Remove `.nojekyll`.
- **Done when:** `npm run dev`, `npm run build`, `npm test` and `npm run lint` all pass on an empty home page. CI (GitHub Actions) runs lint, typecheck and tests.

### Phase 1: Types and curated content
- Write `lib/schemas/passage.ts`. Port `DATA` to `content/topics.ts` and `content/library.ts` through the adapter.
- **Done when:** a unit test runs `Passage.parse` on all 32 curated passages and checks the 8 topic IDs.
- ✅ **Done.** Converted by `scripts/migrate-legacy.ts`. Topic icons became JSX in `content/topic-icons.tsx` instead of files in `public/icons/`, because a separate `.svg` file can't use the CSS `currentColor` the topic colours rely on. Tests cover the schema, the content, and an exact comparison with the legacy data.

### Phase 2: Teleprompter engine, without speech
- `lib/teleprompter/*` with unit tests, then `useTeleprompter`, `<Teleprompter>`, `<ReaderControls>`, `<ProgressBar>`, `<Countdown>`.
- `/read/[passageId]` renders a curated passage.
- **Done when:** play, pause, restart, the three speeds, keyboard shortcuts and resizing behave like `legacy/index.html` side by side, and a Playwright test covers play → pause → restart → end.
- ✅ **Done.** Desktop and mobile screenshots of the new reader and the legacy app match at the same point in a passage. Playwright tests (with a fake clock) cover the countdown, play, pause, restart, the end, "Done" playing again, Space/R/Escape, speed and its persistence, the 404 page and links from the home page. CI runs them against the production build. Until Phase 4, the home page is a plain list of passages.

### Phase 3: Speech
- `useSpeechSynthesis` (tap a word, Listen) and `useSpeechRecognition` (Check me), with `matchWords` unit tests.
- **Done when:** the manual checklist steps 5–8 from the README pass in Chrome or Edge, and a browser without recognition shows a toast and nothing breaks.
- ✅ **Done (automated part).** End-to-end tests use fake Web Speech APIs. They cover tapping a word (pauses, speaks at rate 0.8), Listen (whole passage at 0.95, stops on a second press or when finished), Check me (underlines, interim handling, restart clears it), a blocked microphone, a browser without recognition, clean-up when leaving, and toasts never covering the controls. Real voices and microphones still need the manual check in Chrome or Edge, because headless browsers cannot speak or listen.

### Phase 4: Home, intro and end screen
- `BookIntro`, `TopicGrid`, `SubtopicSheet`, "Surprise me", the no-repeat picker (`seen` set), `EndScreen` with vocabulary audio, and Next/Previous.
- **Done when:** the full curated experience matches the legacy app, and the legacy app can be removed from the main navigation.
- ✅ **Done.** Screenshots of the home page (light, dark, mobile), the subtopic sheet, the intro and the end screen match the legacy app. Choices made along the way:
  - The topic grid and the sheet are one component, `Library`. The sheet is a native `<dialog>` (focus, Escape and backdrop for free), not shadcn's Sheet.
  - Like the legacy app there is **Next** but no Previous button; the browser's Back goes to the previous passage.
  - The current selection (topic or subtopic) and the seen passages are kept in `sessionStorage` for the tab. A passage opened from a link continues in its whole topic.
  - The intro plays on a full page load, as in the legacy app, but not when you come back to the library from a passage.
  - Playwright tests freeze the fake clock (`freezeClock`). `clock.install()` alone lets time flow, which made countdown checks depend on how fast the page loaded.

### Phase 5: AI generation API (server only)
- `lib/ai/*`, the route handler, `validatePassage`, `lib/quota.ts` (anonymous cookie, IP backstop, reserve and refund), and `GET /api/passages/quota`.
- Tests use the AI SDK's mock language model (from `ai/test`), so CI never calls Gemini.
- **Done when:** the API tests cover 200, 400, 429, 502 and the retry path. Quota tests check that the 11th request on the same day gets 429, a failed generation does not use quota, a new day resets the count, and the IP backstop applies when cookies are cleared. A manual `curl` with a real key returns a passage that passes `Passage.parse`. Generate about 10 samples across topics and the three lengths, and read them next to the curated passages: do they feel like the same book? Spot-check the Arabic translations.

### Phase 6: Generation UI and comprehension check
- `/generate` with `GenerateForm` (topic, optional cultural angle and region, length; no level picker), the "N of 10 left today" counter, the card shown when the limit is reached, loading and error states, and the "AI-generated" label. Add `ComprehensionCheck` to the end screen for all passages. Write or draft and review questions for the curated set.
- `lib/history.ts`, using `localStorage` only for now: reading history, quiz scores and saved passages for anonymous users.
- **Done when:** in Playwright with a mocked route, you can generate → read → answer the question → see the explanation, the error path falls back to curated passages, and history survives a reload.

### Phase 7: Database and optional accounts
- **Database:** Postgres + Drizzle (schema in §4.3, migrations committed). Store every generated passage, so `/read/[uuid]` works after a refresh and as a shared link.
- **Auth.js:** Google first, then the email link. Add `UserMenu`, `/signin` (with "Continue without an account"), `/account` with delete account, and `SaveNudge`.
- **Quota:** the account key and the one-time merge (§4.4).
- **History:** server storage in `lib/history.ts`, plus `importLocalHistory` on the first sign-in (§4.5).
- **Done when:**
  - **The anonymous end-to-end tests from Phases 2–6 pass without any changes.** This is the most important check.
  - After signing in, history appears in a second browser.
  - 6 anonymous passages and then signing in leaves 4.
  - Signing out does not reset the count.
  - Deleting an account removes all of that user's rows.
  - A test shows that user A cannot read or change user B's data.

### Phase 8: Improvements (optional, in order of value)
- Use `streamObject` to preview the title and subject while generating.
- Cache identical requests (`topic + subject + region + length`) to save tokens. A cached result costs nothing, but it still counts against the user's 10, which keeps the limit easy to understand.
- Add reading streaks and a score summary on `/account`.

### Phase 9: Ship
- Deploy to Vercel with every variable in §6 set. In Google Cloud, set up the OAuth consent screen and add the production redirect URI (`https://<domain>/api/auth/callback/google`). Verify the sending domain in Resend.
- Rewrite the README for v2: setup, environment variables, scripts, deployment, and updated privacy notes (passage requests go to Google Gemini, accounts store name and email).
- **Done when:** the production smoke test passes on desktop and mobile, both signed out and signed in, and the Lighthouse accessibility score is ≥ 95.

---

## 6. Deployment and configuration

| Variable | Where | Purpose |
| --- | --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Server only | Read automatically by `@ai-sdk/google` |
| `GEMINI_MODEL` | Server only | Model ID (default `gemini-3.8-flash`) |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Server only | Quota counters in production (Phase 5+) |
| `DATABASE_URL` | Server only | Postgres connection (Phase 7+) |
| `AUTH_SECRET` | Server only | Signs Auth.js sessions |
| `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET` | Server only | Google sign-in |
| `AUTH_RESEND_KEY` / `EMAIL_FROM` | Server only | Email sign-in links |
| `AUTH_TEST_MODE` | Test only | Enables the test sign-in provider. Never set it in production. |
| `QUOTA_DAILY_LIMIT` | Server only | Passages per browser per day (default `10`) |
| `QUOTA_DAILY_LIMIT_USER` | Server only | Passages per account per day (default: same as above) |
| `QUOTA_IP_DAILY_LIMIT` | Server only | Backstop per IP per day (default `30`) |
| `QUOTA_TZ` | Server only | Timezone for the daily reset (default `Asia/Riyadh`) |
| `QUOTA_IP_SALT` | Server only | Salt for hashing IPs before storing them |

- **Hosting:** Vercel. GitHub Pages cannot run the API route. If static hosting has to stay, the only option is a separate backend (for example, a Cloudflare Worker) for generation, which this plan does not cover.
- No `NEXT_PUBLIC_` variable ever holds a secret.

---

## 7. Decisions

| # | Decision | Effect on the design |
| --- | --- | --- |
| 1 | **The AI writes the Arabic translation** for each vocabulary word. | `VocabEntry.arabic` is generated, using Modern Standard Arabic and the meaning in context. Generated passages carry the "AI-generated" label. |
| 2 | **10 passages per user per day.** | `lib/quota.ts`: browser key, account key (when signed in) and IP backstop, reserve and refund, reset at midnight `QUOTA_TZ` (§2.6, §4.4). Curated passages are unlimited. |
| 3 | **Accounts exist, but signing in is optional.** *(Changed: v1 was going to have no accounts.)* | Auth.js with Google and email link, Postgres + Drizzle (§4). Anonymous users can do everything. Signing in adds sync and a library. Built in Phase 7, after the anonymous app works. |
| 4 | **No English-level setting.** | No `level` field anywhere. The prompt copies the tone of the curated library through few-shot examples. Generation is controlled by topic, cultural angle and length (`short` / `standard` / `long`, set from the existing 71–100-word passages). |
| 5 | **Model: `gemini-3.8-flash`.** | Default in `lib/ai/model.ts`. It can be overridden with `GEMINI_MODEL`. |

Still open, but nothing is blocked: the daily-reset timezone (`Asia/Riyadh` is a placeholder), and whether signed-in users should later get a higher limit (`QUOTA_DAILY_LIMIT_USER`).
