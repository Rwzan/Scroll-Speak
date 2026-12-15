# Scroll & Speak — Architecture (v2)

This document is the plan, and now the record, of the move from one static `index.html` to a full-stack, AI-powered Next.js app.

**Status:** Phases 0–9 are built: the shared library (ADR-28), optional Google accounts with synced history and words (ADR-29, ADR-30), the Progress page (`/account`, ADR-31) and the streamed preview while a passage is written (ADR-32). Not built (ADR-33): email sign-in links and word translation (the owner's decision), and a cache for identical generate requests. Deliberate deviations from the original plan are recorded as ADRs in §8.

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
7. **Upgrade, not port.** The legacy app is the starting point for content and intent, not the target. Every phase should leave the product better than the legacy app in usability, accessibility and look, while keeping its identity: the leather-bound book, parchment and gold, Cinzel and Garamond, and the Arabic typography (ADR-1).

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
│   ├── migrate-legacy.ts            # One-time: legacy/index.html → src/content/* (npm run migrate:legacy)
│   ├── migrate.ts                   # Applies drizzle/ migrations before next build (skipped without a database)
│   └── sample-passages.ts           # Phase 5 review: 10 real passages from a running server → samples/
├── drizzle/                         # SQL migrations from drizzle-kit (npm run db:generate), committed
│
├── public/                          # Static assets (favicon etc.)
│
├── src/
│   ├── app/
│   │   ├── layout.tsx               # Fonts (next/font), ThemeProvider (next-themes), TooltipProvider, <Toaster/>
│   │   ├── page.tsx                 # Home: book intro, continue reading, this week, the library
│   │   ├── globals.css              # Tailwind 4 config: design tokens (light + dark), book utilities
│   │   ├── read/
│   │   │   └── [passageId]/page.tsx # Reading stage: curated slug (later also a stored generated uuid)
│   │   ├── words/
│   │   │   └── page.tsx             # My words: saved words and their review
│   │   ├── generate/page.tsx        # "Write a new passage": form, quota, your passages → reading stage
│   │   ├── signin/page.tsx          # Sign in with Google, or continue without an account (?next= stays on this site)
│   │   ├── privacy/page.tsx         # What is stored, with and without an account
│   │   ├── account/page.tsx         # Progress: streaks, totals, calendar, topics, history; the account (ADR-31)
│   │   └── api/
│   │       ├── auth/[...all]/route.ts # Better Auth: Google sign-in, callback, session, sign out (404 when off)
│   │       ├── me/route.ts           # GET { enabled, user } · DELETE: delete my account and its data
│   │       ├── me/data/route.ts      # GET / PUT: synced history and words (merged on the server)
│   │       ├── library/route.ts      # GET: shared passages (metadata, newest first, CDN-cached 30 s)
│   │       └── passages/
│   │           ├── generate/route.ts # POST: AI passage generation (§2); stores it in the shared library
│   │           ├── quota/route.ts    # GET: passages left today
│   │           └── [id]/report/route.ts # POST { reason }: one report per network; 3 hide it for everyone
│   │
│   ├── components/
│   │   ├── ui/                      # shadcn/ui (Base UI flavour, ADR-2): button, dialog, dropdown-menu,
│   │   │                            #   toggle-group, tooltip, badge, card, progress, separator, skeleton, sonner
│   │   ├── theme/
│   │   │   ├── ThemeProvider.tsx    # next-themes, class strategy, system default
│   │   │   └── ThemeToggle.tsx      # Light / Dark / System menu (header and reader)
│   │   ├── layout/
│   │   │   ├── BookFrame.tsx        # Ornament columns + SiteHeader around non-reader pages
│   │   │   └── SiteHeader.tsx       # Logo, Library / My words (due count), streak, theme toggle
│   │   ├── intro/
│   │   │   ├── BookIntro.tsx        # Opening book: cover, curling pages, light, camera (full page loads only)
│   │   │   ├── book-pose.ts         # Pure page-curl geometry, shading and timeline (unit-tested)
│   │   │   └── intro.module.css     # The one CSS module: the 3D book (ADR-4)
│   │   ├── home/
│   │   │   ├── Library.tsx          # Composes the home: cards, library heading, grid, sheet
│   │   │   ├── ContinueCard.tsx     # "Continue reading" (resume at the saved place) or a welcome card
│   │   │   ├── WeekCard.tsx         # This week: days read, totals, streak, Surprise me
│   │   │   ├── TopicGrid.tsx        # Topic medallions with "n of 4 read"
│   │   │   └── SubtopicSheet.tsx    # shadcn Dialog: bottom sheet on phones, panel from sm
│   │   ├── reader/
│   │   │   ├── ReaderStage.tsx      # Composition root for reading (§3.1)
│   │   │   ├── ReaderHeader.tsx     # Back, where you are, text size, theme
│   │   │   ├── ProgressScrubber.tsx # role="slider": drag / keys to seek, times
│   │   │   ├── Teleprompter.tsx     # Word spans: data-state (engine), data-said, data-spoken
│   │   │   ├── ReaderControls.tsx   # Speed, Previous / Restart / Play / Next, Listen, Check me
│   │   │   ├── Countdown.tsx
│   │   │   ├── EndScreen.tsx        # Score, vocabulary (save), words to practise (save)
│   │   │   ├── VocabularyCard.tsx
│   │   │   ├── StageFallback.tsx    # Empty stage: Suspense fallback / App Shell
│   │   │   ├── messages.ts          # Speech error and status messages
│   │   │   ├── ComprehensionCheck.tsx # The end-screen question: first answer counts, then the explanation
│   │   │   └── GeneratedReader.tsx  # /read/{uuid}: a passage from this browser (or "not on this device")
│   │   ├── words/
│   │   │   ├── MyWords.tsx          # Saved words, familiarity, remove, start review
│   │   │   └── ReviewSession.tsx    # Flashcards: hear, reveal, "Knew it" / "Not yet"
│   │   ├── generate/
│   │   │   ├── GenerateForm.tsx     # Topic, angle, region, length; quota line, writing, errors, limit card
│   │   │   └── MyPassagesList.tsx   # "Your passages": open again or remove
│   │   └── account/                 # UserMenu, AccountActions (avatar, sign out, delete), ProgressOverview, SignInCard, SaveNudge, AccountSync
│   │
│   ├── hooks/
│   │   ├── useTeleprompter.ts       # Engine + status (idle…ended), countdown, seek, keyboard (§3.3)
│   │   ├── useSpeechSynthesis.ts    # { supported, speaking, speak(text, {rate, onEnd, onWord}), cancel }
│   │   ├── useSpeechRecognition.ts  # { supported, listening, saidIndices, error, start, stop, reset }
│   │   ├── useReadingSpeed.ts       # useReadingSpeed ("wpm") and useTextScale ("textScale")
│   │   ├── useReducedMotion.ts
│   │   └── useGeneratePassage.ts    # { state, quota, generate, reset }: the API, quota headers, Passage.parse
│   │
│   ├── lib/
│   │   ├── schemas/
│   │   │   ├── passage.ts           # Zod: Passage, GeneratedPassage, VocabEntry, ComprehensionQuestion, GenerateRequest
│   │   │   └── topic.ts             # Topic and Subtopic types
│   │   ├── teleprompter/
│   │   │   ├── tokenize.ts          # Tokens, speechText (Listen text + word offsets), tokenAtChar
│   │   │   ├── timing.ts            # Duration, progress, seek (progressForLine), clock, speeds, text sizes
│   │   │   ├── lines.ts             # Nearest-line lookup for highlighting
│   │   │   └── engine.ts            # TeleprompterEngine: rAF loop, writes to the DOM (ADR-3)
│   │   ├── speech/
│   │   │   ├── matchWords.ts        # matchWords (legacy markSaid) + SpokenWordTracker (ADR-10)
│   │   │   └── missedWords.ts       # Words "Check me" didn't hear, for the end screen
│   │   ├── ai/
│   │   │   ├── model.ts             # Gemini (GEMINI_MODEL, default gemini-3.8-flash), or null without a key
│   │   │   ├── prompts.ts           # SYSTEM_PROMPT, buildPrompt (few-shot from the topic, retry feedback)
│   │   │   ├── generate.ts          # generatePassage: two attempts, validate, add id/source/topicId
│   │   │   ├── validatePassage.ts   # The §2.5 checks, as messages the retry prompt can quote
│   │   │   └── lengths.ts           # short / standard / long targets (not server-only: the form uses them)
│   │   ├── api/passages.ts          # Handler factories: generate, quota, library, report (injectable deps)
│   │   ├── auth.ts                  # Better Auth (Google, Drizzle adapter); getAuth() null when not configured
│   │   ├── account.ts               # Client: { enabled, user } from /api/me; signInWithGoogle, signOutOfAccount
│   │   ├── sync.ts                  # mergeHistory / mergeWords: two devices' data merged, nothing lost (pure)
│   │   ├── api/me.ts                # Handler factories: me, data (sync), delete
│   │   ├── community.ts             # Shared library on the server: share, get, list, report (server only)
│   │   ├── shared-library.ts        # Shared library on the client: list, "From readers" pool, reported ids
│   │   ├── local-store.ts           # Typed localStorage store + useSyncExternalStore hook
│   │   ├── progress.ts              # History schema; continue reading, topic progress, week, streak (pure)
│   │   ├── words.ts                 # Word list schema; save, remove, Leitner review schedule (pure)
│   │   ├── history.ts               # One API: history, quiz scores, words, generated passages (localStorage now)
│   │   ├── my-passages.ts           # Generated passages kept in this browser (pure, capped at 60)
│   │   ├── trail.ts                 # Previous / Next trail (pure, ADR-8)
│   │   ├── picker.ts                # pickPassage (no repeats until all read), poolFor, selectionFor
│   │   ├── reading-session.ts       # Tab session (sessionStorage): selection, seen, trail, resume (ADR-7)
│   │   └── quota.ts                 # Daily limit: visitor cookie + IP keys, reserve/refund, Upstash or memory
│   │
│   ├── db/
│   │   ├── schema.ts                # Drizzle tables: passages, reports (accounts tables in Phase 7)
│   │   └── index.ts                 # defaultDb(): Neon over HTTP, or null without DATABASE_URL (server only)
│   │
│   ├── content/
│   │   ├── index.ts                 # Public API: library, topics, getPassage, getPassages, getTopic
│   │   ├── topics.ts                # 8 topics: id, name, color, subtopics; TOPIC_IDS / TopicId
│   │   ├── topic-icons.tsx          # Icon shapes as JSX (inline SVG so CSS currentColor applies)
│   │   ├── library.ts               # 32 curated passages, typed as Passage (as migrated)
│   │   ├── questions.ts             # One comprehension question per curated passage (joined in index.ts)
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

The passage itself is never read before it is complete: the teleprompter has to measure the full text before it can work out line positions and duration, so a partial passage cannot start scrolling. By default the answer is one complete, validated JSON response. Since Phase 8 the form asks for a stream (`Accept: application/x-ndjson`): the title and subject are sent as soon as the model has written them, shown on the "the scribe is writing…" card, and the validated passage follows (ADR-32).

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

> Outline from planning. The implementation (Phase 5) follows it with three differences, recorded in ADR-19 to ADR-21: AI SDK v7's `generateText({ output: Output.object(...) })`, the handler built by a factory in `lib/api/passages.ts` so tests can pass a mock model and quota, and a retry prompt that lists what was wrong. It also answers **503 `not_configured`** when no API key is set, before touching the quota.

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

The project uses **`gemini-3.8-flash`**. The ID can still be overridden with `GEMINI_MODEL`, so you can try another Gemini model without changing code. When it is overloaded, rate limited or too slow, the same request falls back to **`gemini-3.5-flash-lite`** (`GEMINI_FALLBACK_MODEL`, ADR-23).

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

The aim is to keep everything the legacy reader did (countdown, reading line, line highlighting, tap a word to hear it, Listen, Check me, speed presets, keyboard shortcuts), split into testable parts, **and to make it better** (decision 7): seeking, text size, word-by-word highlighting during Listen, Previous, saved progress, light and dark readers, and an end screen that turns mistakes into practice.

### 3.1 Layers and contracts

```text
ReaderStage (client, composition root, owns `passage`; mounted with key={passage.id})
 ├─ useTeleprompter({ wpm, startAt, onExit, onEnded, onRestart, keyboard })
 │     ──► { viewportRef, textRef, lineRef, progressRef, elapsedRef, totalRef,
 │           status: "idle" | "countdown" | "playing" | "paused" | "ended", count, reducedMotion,
 │           play, pause, toggle, restart, seek(fraction), seekToWord(index), getProgress }
 ├─ useSpeechSynthesis()   ──► { supported, speaking, speak(text, { rate, onEnd, onWord }), cancel }
 ├─ useSpeechRecognition({ words })
 │     ──► { supported, listening, saidIndices: ReadonlySet<number>, error: { problem, id } | null,
 │           start(): boolean, stop, reset }
 ├─ useReadingSpeed() / useTextScale()   ──► [value, set]   (localStorage "wpm", "textScale")
 ├─ useWordList() + addWord / deleteWord, saveProgress / saveCompletion   (lib/history)
 │
 ├─ <ReaderHeader />        back, where, text size, theme
 ├─ <ProgressScrubber />    slider; the engine writes --progress and aria-valuenow/-text each frame
 ├─ <Teleprompter paragraphs saidIndices spokenIndex onWordTap />
 ├─ <Countdown />
 ├─ <ReaderControls />      speed · Previous · Restart · Play/Pause · Next · Listen · Check me
 └─ <EndScreen />           score · ComprehensionCheck · vocabulary (save) · words to practise (save)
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

- **Render once.** `<Teleprompter>` renders each token as `<span data-i={index}>`. It re-renders only when the passage, `saidIndices` or the spoken word changes.
- **Animate through the engine.** `TeleprompterEngine` (ADR-3) runs the `requestAnimationFrame` loop and writes the text `transform`, the scrubber's `--progress`, `aria-valuenow`/`aria-valuetext` and the time labels directly. React state changes only for `status` and the countdown number.
- **Status.** `idle` (waiting for Play) · `countdown` · `playing` · `paused` · `ended`.
- **Reduced motion** (`prefers-reduced-motion`) **skips the countdown**: the reader starts `idle` and waits for Play, and Restart returns to `idle` at the top. Colour transitions and the intro are off too.
- **Seek.** `seek(fraction)` jumps (cancelling a countdown; playing stays playing, otherwise paused). `seekToWord(i)` puts a word on the reading line (used to follow the voice during Listen). The scrubber is a `role="slider"`: drag, click, ←/→/Home/End. Outside it, ←/→ jump 5%.
- **Measure** word `offsetTop`s and the reading line (42% of the viewport) on mount, on font load, and through a `ResizeObserver` on the viewport *and* the text (so a text-size change re-measures). `rescaleElapsed` keeps the place when the speed changes.
- **Line highlighting** sets `data-state="done" | "now" | "ahead"` on each word span, only when the line changes.
- **Resume.** `startAt` starts at a saved place ("Continue reading").
- **Keyboard:** Space, R, ←/→ while reading; Escape always goes back to the library (also on the end screen, where the others are off).
- **Clean up and hide.** Effects stop the loop, timers, speech and recognition. Because Next.js keeps visited pages alive in `<Activity>` (ADR-6), layout-effect clean-ups also reset the status, the end screen and the marks, and save the reading place.
- **Route and instant navigation:** see ADR-5.

### 3.4 Speech hooks

- **`useSpeechSynthesis`** exposes `supported` (false on the server and in browsers without speech), `speaking`, `speak` and `cancel`. It picks an `en-US` voice once voices load, and cancels speech on unmount. `speak` accepts `onWord(charIndex)`, fed by the utterance's `boundary` events.
- **Word-by-word Listen.** Listen speaks `speechText(tokens)`: the same tokens the reader shows, with the start offset of each word. A boundary event's `charIndex` maps back to a word (`tokenAtChar`), which is highlighted (`data-spoken`) and brought to the reading line (`seekToWord`). Voices that report no boundaries simply read without the highlight (ADR-9).
- **`useSpeechRecognition({ words })`** exposes `supported`, `listening`, `saidIndices` (the words recognised so far, as state), `error` (`{ problem, id }`, where problem is `unsupported | blocked | no-microphone | network | unavailable`; the id makes a repeat a new event), `start` (returns whether it started), `stop` and `reset`. The reader shows `error` as a toast and passes `saidIndices` to `<Teleprompter>` (underlines).
- **Matching** is the legacy `markSaid` look-ahead (`matchWords`), plus `SpokenWordTracker` for interim results (ADR-10).
- **Toasts** (shadcn Sonner) appear top-center, below the top bars, so they never cover the controls (an end-to-end test checks desktop and mobile).

### 3.5 Where AI passages enter

```text
/generate  ─ GenerateForm ─► useGeneratePassage() ─► POST /api/passages/generate
                                   │
                                   ▼ Passage (validated again on the client with Passage.parse)
                          <ReaderStage passage={…} />   ← the same component /read/[id] uses
```

Until Phase 7, generated passages are kept in this browser's `localStorage` (`ss:passages`, the newest 60, ADR-24), so refreshing, Back, Previous and Continue reading open the same passage instead of generating another. `/read/[passageId]` sends a UUID that is not in the library to `GeneratedReader`, which reads it from there. From Phase 7 every generated passage is stored in Postgres, whether or not the user is signed in, and `/read/[uuid]` works after a refresh and as a link to share.

### 3.6 Styling

- **Tailwind 4 tokens.** `globals.css` holds the design tokens in light (`:root`) and dark (`.dark`): shadcn's semantic tokens (`background`, `primary`, `muted`, `border`, `ring` …) mapped onto the book palette, plus book tokens exposed as Tailwind colours: `page`, `gold`, `burgundy`, `ornament`, `paper*` (vocabulary and flashcards), `leather*` ("Continue reading"), and `stage*` / `word-*` for the reader. Components use these classes, not hex values.
- **Book utilities** (`@utility`): `ornament-column`, `page-frame` (double rule), `rosette-corners`, `rosette-rule`, `seal` (the burgundy button ring), `reader-fade`.
- **shadcn/ui** (Base UI flavour, ADR-2): Button, Dialog (subtopic sheet), DropdownMenu (theme), ToggleGroup (speed), Tooltip (icon buttons), Badge, Sonner. They take the book look from the tokens.
- **Light and dark** with `next-themes` (class strategy, system default, choice remembered). The toggle is in the site header and the reader. The **reader has its own light and dark stages**: parchment by day, leather and candlelight by night (ADR-11).
- **Typography:** Cinzel (headings), EB Garamond (body), Cormorant Garamond (italic accents), Amiri (Arabic, with `lang="ar" dir="rtl"`), all through `next/font`. The reader text scales with `--reader-scale` (text size control).
- **Per-topic colour** is the CSS variable `--c`, used as `bg-(--c)`.
- The intro keeps its 3D choreography in a CSS module (ADR-4).

### 3.7 Progress, words and navigation

- **History** (`lib/progress.ts` + `lib/history.ts`, localStorage `ss:history`): finished passages (with Check me counts) and the passage in progress. From it: **Continue reading** (resume between 3% and 95%), **topic progress** ("2 of 4 read"), **this week** (Monday to Sunday), the **streak** (days in a row, alive until today ends) and week totals. The reading place is saved when you pause, leave or close the tab.
- **My words** (`lib/words.ts`, localStorage `ss:words`): words saved from the vocabulary cards or from **Words to practise** (words Check me didn't hear, without short function words). Review is a five-box Leitner schedule (0, 1, 3, 7, 14 days): a known word moves up a box, a missed word goes back to box 1. The header shows how many are due.
- **Previous / Next** (`lib/trail.ts`, ADR-8): a browser-history-like trail of passages opened in this tab. Previous steps back; Next steps forward through visited passages, then picks a new one from the current selection (no repeats until all were read).
- Phase 7 moves history and words to the server for signed-in users behind the same `lib/history` functions (§4.5).

---

## 4. Accounts (optional sign-in)

> Built with **Better Auth** instead of Auth.js (ADR-29), Google only for now, and with history and words synced as one merged document per user (ADR-30). The outline below is the original plan; the ADRs record where the build differs.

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

> As built (ADR-31): `/account` is **Progress**, a tab for everyone, signed in or not. The avatar menu has *Progress & account* and *Sign out*; deleting the account is on the page.

### 4.7 Security and privacy

- **What is stored from Google:** only name, email and avatar.
- **Secrets:** `BETTER_AUTH_SECRET` signs sessions. Better Auth checks the origin of its own POST routes (CSRF).
- **Server actions** take the `userId` **only from `auth()`**, never from what the client sends. Every query is filtered by that ID.
- **Tests:** a test checks that one user can never read or change another user's history or library.
- **Playwright:** the e2e server has no database, so accounts are off there; the account screens are tested with `/api/me` mocked, and the account API and syncing against PGlite (`tests/api/accounts.test.ts`), including that one user can't read or change another's data.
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
- **Done when:** the full curated experience works without the legacy app.
- ✅ **Done**, but built as a close copy of the legacy app (CSS modules, a native dialog, no Previous, no theme toggle). Phase 4.5 corrects that (ADR-1).

### Phase 4.5: Redesign and alignment with the plan
- **Goal:** upgrade, not port (decision 7). Direction "A · Refined book" was chosen from two mock-ups.
- **Structure and contracts:** hook interfaces as in §3.1 (`idle`, `seek`, reduced motion skipping the countdown; speech hooks with `supported`, `saidIndices`, `error`), Previous, the planned component names (`TopicGrid`, `SubtopicSheet`), `lib/history`.
- **Styling:** Tailwind tokens and book utilities, shadcn/ui components, `next-themes` with a light/dark/system toggle; CSS modules removed except the intro (ADR-4).
- **Upgrades:** word-by-word Listen highlighting, a seekable progress bar, text size, Continue reading, topic progress, this week and the streak, Words to practise, a personal word list with review (`/words`), light and dark readers.
- **Done when:** lint, typecheck, unit tests, build and the end-to-end suite pass; screenshots checked in light, dark and mobile.
- ✅ **Done.** 145 unit tests and 40 end-to-end tests. End-to-end tests now run against the production build locally as well (ADR-12).

### Phase 5: AI generation API (server only)
- `lib/ai/*`, the route handler, `validatePassage`, `lib/quota.ts` (anonymous cookie, IP backstop, reserve and refund), and `GET /api/passages/quota`.
- Tests use the AI SDK's mock language model (from `ai/test`), so CI never calls Gemini.
- **Done when:** the API tests cover 200, 400, 429, 502 and the retry path. Quota tests check that the 11th request on the same day gets 429, a failed generation does not use quota, a new day resets the count, and the IP backstop applies when cookies are cleared. A manual `curl` with a real key returns a passage that passes `Passage.parse`. Generate about 10 samples across topics and the three lengths, and read them next to the curated passages: do they feel like the same book? Spot-check the Arabic translations.
- ✅ **Done (automated part).** `tests/api/generate.test.ts` runs the real handlers with `MockLanguageModelV4` and an in-memory store with a controllable clock: 200 (with server-owned fields and quota headers), every 400 case (none reach the model or the quota), 503 without a key, the three retry paths (failed checks, a thrown error, output that doesn't match the schema), 502 with the refund, the 11th request, midnight in `QUOTA_TZ`, the IP backstop and a forged cookie. `tests/unit/validate-passage.test.ts` covers the checks, the prompts and the timezone maths (including a DST change). The built server was checked with `curl` (quota, 400, 503). **Still manual:** with `GOOGLE_GENERATIVE_AI_API_KEY` in `.env.local`, run `npm run build && npm run start`, then `npm run sample:passages`. It requests 10 passages across topics and lengths, checks each with `Passage.parse`, and writes them to `samples/` to read next to the curated ones.

### Phase 6: Generation UI and comprehension check
- `/generate` with `GenerateForm` (topic, optional cultural angle and region, length; no level picker), the "N of 10 left today" counter, the card shown when the limit is reached, loading and error states, and the "AI-generated" label. Add `ComprehensionCheck` to the end screen for all passages. Write or draft and review questions for the curated set.
- `lib/history.ts`, using `localStorage` only for now: reading history, quiz scores and saved passages for anonymous users.
- **Done when:** in Playwright with a mocked route, you can generate → read → answer the question → see the explanation, the error path falls back to curated passages, and history survives a reload.
- ✅ **Done.** `tests/e2e/generate.spec.ts` mocks both API routes with `page.route` and covers generate → read → wrong answer → explanation and lock → reload (same passage, no second request) → "Your passages"; a curated passage's correct answer and its score; 502 with "Read a curated passage instead"; the limit card (0 left, and a 429 on the page); a generated link that isn't in this browser; the header and home links. All 32 curated passages have a question (`content/questions.ts`, written from each passage, answers spread over the four positions). Beyond the plan: "Your passages" on `/generate`, "Write another" and an AI note on the end screen, and a "Write" link in the header with an invitation on the home page.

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
- ✅ Preview the title and subject while generating (ADR-32).
- ✖ Cache identical requests (`topic + subject + region + length`) to save tokens. Not built (ADR-33).
- ✅ Reading streaks and a score summary on `/account` (ADR-31).

### Phase 9: Ship
- Deploy to Vercel with every variable in §6 set. In Google Cloud, set up the OAuth consent screen and add the production redirect URI (`https://<domain>/api/auth/callback/google`). Verify the sending domain in Resend.
- Rewrite the README for v2: setup, environment variables, scripts, deployment, and updated privacy notes (passage requests go to Google Gemini, accounts store name and email).
- **Done when:** the production smoke test passes on desktop and mobile, both signed out and signed in, and the Lighthouse accessibility score is ≥ 95.
- ✅ README rewritten for v2. Lighthouse (local production build): accessibility 100 on every page, best practices 100, SEO 100 (except `/signin`, which is `noindex` on purpose). Dark-mode burgundy was lightened to pass contrast. The production smoke test is `npm run test:smoke` (`tests/smoke`, desktop and phone, signed out, read-only; `SMOKE_URL` picks the site). Signing in is checked by hand.

---

## 6. Deployment and configuration

| Variable | Where | Purpose |
| --- | --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Server only | Read automatically by `@ai-sdk/google` |
| `GEMINI_MODEL` | Server only | Model ID (default `gemini-3.8-flash`) |
| `GEMINI_FALLBACK_MODEL` | Server only | Used when the primary is overloaded or too slow (default `gemini-3.5-flash-lite`; `none` turns it off) |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` | Server only | Quota counters in production (Phase 5+). `KV_REST_API_URL` / `KV_REST_API_TOKEN`, set by the Vercel Marketplace integration, work too |
| `DATABASE_URL` | Server only | Postgres (Neon) for the shared library; set by the Vercel Neon integration (`POSTGRES_URL` works too). Without it, generated passages stay in the browser |
| `BETTER_AUTH_SECRET` | Server only | Signs sessions (a long random string) |
| `BETTER_AUTH_URL` | Server only | The site's address, e.g. `https://scroll-speak-sand.vercel.app` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Server only | Google sign-in. Redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google` |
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

---

## 8. Architecture Decision Records

Deliberate deviations from the original plan, and decisions the plan didn't cover. Each has a reason; revisit them when the reason changes.

| ADR | Decision | Why |
| --- | --- | --- |
| **ADR-1** | **Upgrade, not port.** Phases 2–4 were built to match the legacy app; Phase 4.5 redesigned them as an upgrade (direction A). | The goal is a better product. The legacy app supplies content, intent and identity, not the target. |
| **ADR-2** | **shadcn/ui in its Base UI flavour** (`base-nova`), not Radix. | It is what `shadcn init` installs for this project. The APIs differ (`render` prop instead of `asChild`, array values in toggle groups), so components follow Base UI's API. |
| **ADR-3** | **The teleprompter loop is a framework-free class** (`TeleprompterEngine`), not code inside the hook. | It writes to the DOM every frame. As a class it is isolated from React's render rules, easy to read next to the legacy functions, and the hook stays small. |
| **ADR-4** | **The intro keeps one CSS module.** Everything else uses Tailwind. | The opening book is a 3D model: covers with board thickness, page blocks with stacked edges, a rounded spine, and pages that curl (each turning page is 14 hinged strips whose outer edge leads, shaded by angle, from `book-pose.ts`). As utility classes it would be unreadable; it's self-contained and never themed. It opens on a front-view close-up of the pressed page edges filling the screen (the camera placed by `closeUpDepth` for the screen height, already the CSS start state so it is the first frame), then pulls back, tips the book over, opens it and turns the pages toward the reader. Camera moves are CSS transitions; the cover, pages and cast shadows run in one `requestAnimationFrame` timeline. |
| **ADR-5** | **The reader route reads `params` inside `<Suspense>`**; an unknown passage returns the 404 page with HTTP 200 and `noindex`. | Required by this Next.js version's instant-navigation check (one shared App Shell for all passage links). With Cache Components the response is streamed, so the status code is fixed before the 404 is known. Curated passages are still prerendered in full. |
| **ADR-6** | **Pages stay alive after navigation (`<Activity>`)**: reader state is reset, and the reading place saved, in `useLayoutEffect` clean-ups; IDs use `useId`. | Next.js with Cache Components hides visited pages instead of unmounting them. Without the resets, Back showed a stale end screen. Layout clean-ups run before the engine's own clean-up, which matters for saving the place. |
| **ADR-7** | **Tab session in `sessionStorage`** (selection, seen passages, trail, resume request); **history and words in `localStorage`** through `lib/history` until Phase 7. | The session belongs to one tab; history and words outlive it. One module hides the storage so Phase 7 can add the server without changing components. |
| **ADR-8** | **Previous / Next follow a trail** (like browser history), not library order. | Next picks at random without repeats, so "previous in the library" would not be where the reader came from. |
| **ADR-9** | **Word-by-word Listen uses speech `boundary` events and degrades silently.** | Many network voices don't report word boundaries. Then Listen reads normally without the highlight, which is no worse than before. |
| **ADR-10** | **`SpokenWordTracker`** sits on top of the legacy matcher. | Interim recognition results re-send growing transcripts; the legacy matcher counted words twice and could underline the wrong one. |
| **ADR-11** | **The reader has light and dark stages** (the legacy stage was always dark). | The theme toggle should apply everywhere. The light stage is a parchment page; the dark one keeps the candlelit leather. |
| **ADR-12** | **End-to-end tests run against the production build**, with a frozen clock, and `waitForReader` steps the clock a frame at a time until the reader is ready. | The dev server streams pages using timers that a frozen clock never fires, and React reveals streamed Suspense content on a timer. A frozen clock is what makes the countdown and scrolling tests deterministic. |
| **ADR-13** | **Toasts top-center.** | At the bottom they covered Play/Pause for four seconds. |
| **ADR-14** | **`Passage` keeps `subject`, `partOfSpeech` and `comprehensionQuestion` optional**; `GeneratedPassage` requires them. | The curated library doesn't have them yet (questions arrive in Phase 6); AI output must. |
| **ADR-15** | **Topic icons are JSX** (`content/topic-icons.tsx`), not files in `public/icons/`. | A separate SVG file can't use `currentColor`, which the topic colours rely on. |
| **ADR-16** | **No `tailwind.config.ts`.** | Tailwind 4 is configured in CSS (`globals.css`). |
| **ADR-18** | **`<html data-hydrated>`** is set once React hydrates (`HydrationMarker`), and tests use `gotoReady` / `stepUntilUrl`. | A click before hydration is lost, and client navigations under a frozen clock only finish when the clock steps. Both caused intermittent end-to-end failures. |
| **ADR-17** | **"My words" and the review schedule are new** (not in the original plan). | Requested in the redesign: missed words become practice, and saved words come back for review. |
| **ADR-19** | **AI SDK v7: `generateText` with `Output.object({ schema: GeneratedPassage })`**, a 13 s timeout per attempt, and Gemini's `thinkingLevel: "low"`. | `generateObject` (the plan's sketch) is the older API. Two attempts must fit the route's 30 s `maxDuration`. A short passage needs little reasoning, and low thinking keeps the wait short. |
| **ADR-20** | **Handlers are built by factories** (`createGenerateHandler({ model, quota })`), and the route files only export the result. With no API key the route answers **503 `not_configured`** before the quota is touched. | Tests run the real handler with a mock model and an in-memory store and clock, without module mocks. Route files may only export handlers and config. A missing key is a server problem, not the visitor's, so it must not use their allowance. |
| **ADR-21** | **The retry tells the model what was wrong** (the problems from `validatePassage`). The checks also reject a repeated vocabulary term and Arabic not written in Arabic script. Each attempt is one model call (`maxRetries: 1` covers only network errors). | A blind retry often repeats the same mistake. The two extra checks catch the failures most likely to reach a learner unnoticed. |
| **ADR-22** | **Quota counters sit behind a `CounterStore` interface:** Upstash Redis when `UPSTASH_REDIS_REST_*` are set, otherwise in memory. A reservation increments every key, and if any is over its limit it is undone at once, so a refused request counts nothing. A malformed `ss_vid` cookie is replaced, never used as a key. | The same code runs in tests, development and production. Undoing a refused reservation keeps a visitor at the limit from pushing the IP counter up for everyone on their network. |
| **ADR-23** | **A fallback model:** `gemini-3.5-flash-lite` is used when `gemini-3.8-flash` is unavailable (503 overloaded, 429 rate limited, 5xx, or a timeout). The same attempt switches at once (the primary is not retried), and the rest of the request stays on the fallback. A request error (such as a bad key) or a passage that fails the checks does not switch. All calls share a 26 s budget. | During the Phase 5 check the primary returned "high demand" for every request. The fallback keeps generation working, and the lighter model writes slightly plainer passages. The primary still serves whenever it can, for quality. |
| **ADR-24** | **Generated passages are kept in `localStorage`** (`ss:passages`, newest 60), not `sessionStorage` as planned. | History, Continue reading and My words point to passages by id, and those outlive the tab. In `sessionStorage` a generated passage would vanish with the tab while its history row stayed, leaving a dead link. |
| **ADR-25** | **Curated questions live in `content/questions.ts`**, joined to the library in `content/index.ts`. | `library.ts` must stay identical to the legacy data (the migration test compares them). The questions are new content, written for each passage. |
| **ADR-26** | **The first answer counts.** The options then lock, the right one is marked, and the explanation appears. The score is stored on the latest reading of that passage (`quizCorrect`). | A quiz that can be retried until correct measures nothing. Showing the answer and the explanation at once turns a wrong answer into learning. |
| **ADR-27** | **From the first user test:** the last line is held on the reading line for its reading time (`endHoldMs`: its words at the chosen speed, at least 900 ms). With "Check me" on, the reader also waits up to 3 s for the last word to be heard. During "Check me", words the line has passed without being heard turn red (`--word-missed`). A one-time tip, "Tap any word to hear it", shows until it is dismissed or a word is tapped (`lib/tips.ts`). | Testers ran out of time on the last sentence, didn't know words could be tapped, and wanted to see their mistakes while reading, not only on the end screen. |
| **ADR-28** | **A shared library, ahead of accounts.** Every generated passage is stored in Postgres (Neon, Drizzle) and offered to every reader in its topic: in "Anything in <topic>" and in a "From readers (AI-generated)" group, labelled "AI-generated · from readers" in the reader. `/read/{uuid}` loads it on any device, falling back to the browser's copy. Passages appear at once; a Report button (four reasons) hides one for the reporter at once and for everyone after reports from 3 different networks (hashed IPs, one each). Migrations run in the build (`scripts/migrate.ts`). Without a database everything works as before. Tests use PGlite with the real migrations. | The owner's decision: generated passages should grow the library for everyone, without waiting for review. Hiding after several independent reports keeps one person from removing a passage alone, while letting readers remove a bad one quickly. Moving the database ahead of sign-in lets accounts (Phase 7) build on it. |
| **ADR-29** | **Better Auth instead of Auth.js**, Google only for now. Sessions in Postgres (60 days). Sign-in turns on only when `DATABASE_URL`, `BETTER_AUTH_SECRET`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are all set; otherwise the site works exactly as without accounts. The browser learns whether accounts are on, and who is signed in, from `GET /api/me`. Deleting the account is our own `DELETE /api/me` (one row; everything else cascades; owned passages keep `ownerId = null`). With an account, the daily limit also counts per account (`quota:user:{id}:{day}`), shared by all its devices. | In December 2026 Auth.js v5 (`next-auth`) is still a beta last released in July, and the Auth.js project has joined Better Auth, which is stable (1.7), maintained, and supports Next 16, Drizzle 0.45 and Vitest 5. Email sign-in links need a domain of our own to send from (Resend can't send from `vercel.app`), so they wait. Better Auth's built-in delete needs a fresh session or a verification email; one checked database delete is simpler and does the same. |
| **ADR-30** | **Syncing is one merged document per user** (`user_data`: the same Zod-checked `History` and `WordList` the browser keeps), not the planned `readings` / `user_prefs` tables. The browser sends its copy (at sign-in, 1.5 s after a change, when the tab is shown again); the server merges it with what it has and returns the result. Readings are the union; a word's latest change wins, and a removal leaves a dated record so another device's older copy doesn't bring it back. Signing out clears this browser's copy (it is safe on the server). Speed and text size stay per device. | The browser already keeps these documents and the reader works offline from them; merging on the server means two devices never overwrite each other, whatever order they sync in. One row per user is enough for a capped history (1,000 readings) and a word list. The first sign-in brings what was read anonymously into the account, so the one-time import (§4.5) needs no separate step. |
| **ADR-31** | **`/account` is "Progress", for everyone**, not an account-only page. It shows the day streak and the longest one, passages read, words said, questions right first time, saved words, a 12-week reading calendar, progress per topic (curated passages, plus those from readers) and the history by day with "read again". Signed in, it also holds the account: sign out and delete (moved from the avatar menu, which now links here). Signed out, it says the progress is in this browser only and offers sign-in. It is a fourth tab; the header chip with the streak links to it too. The bottom tab bar now shows below `md` (768 px), not only below `sm`. | Anonymous readers have the same history in their browser and had no way to see it. One page for progress and account keeps the menu short. Four links, the streak, the theme and the avatar don't fit in one header row between 640 and 768 px, so tablets in portrait get the tab bar like phones. |
| **ADR-32** | **A streamed preview while writing.** With `Accept: application/x-ndjson`, the generate route answers with one JSON object per line: `preview` (`title`, then `subject`, each sent only once it is complete), then `passage` (and `shared`) or `error` (with the refunded `remaining`). Errors before writing starts (400, 429, 503) stay plain JSON, and without the header the route answers as before. `generatePassage` uses `streamText` only when asked for a preview, and rethrows the model's own errors, so the fallback (ADR-23) and retries work the same. | The plan's Phase 8 item. Measured on the live key, nearly all the wait is before the model's first word (from 3 s to 30 s); once it starts, the whole passage arrives in about 2–3 s. So the preview shows the title one to three seconds early: a small gain, kept because it costs little and the card feels alive. |
| **ADR-33** | **Not built:** email sign-in links and translation of tapped and saved words (the owner's decision), and a cache for identical generate requests. | The cache: since every passage joins the shared library (ADR-28), earlier passages are already offered to everyone; a cache would answer "Write my passage" with an old passage, which is not what the reader asked for. |
| **ADR-34** | **The home page is a book's contents page** (after an Impeccable critique, 26/40). Each topic is a chapter whose lines are its subtopics (and "From readers · AI-generated"), each with a dotted leader, how many passages it holds or how many are read, and a ✓ when finished; a line opens the next unread passage there and Next stays in it; "Next unread in …" picks from the whole topic. Passage titles are not listed, by the owner's decision: topics will hold dozens of passages and readers add more every day, so the page must not grow with them (re-reading a particular passage is on Progress, under History). Desktop shows every chapter in two columns; smaller screens fold each open. The subtopic sheet is gone. A first visit gets a three-step "how it works" with an Arabic line and no empty scorecard (no "This week", no 0-day streak, no "0 read"); one Surprise me. Passage and topic titles are EB Garamond in normal case; Cinzel stays for the brand and labels. The full book intro plays once (`ss:intro-seen`, marked on `<html>` before paint); later visits get a 1.25 s leather cover that swings open; a tap anywhere skips either. | The library looked like any learning dashboard; a contents page carries the book identity into the choosing itself. Readers are Arabic-speaking self-learners with no teacher, so the first screen explains a session; all-caps Cinzel is hard to read in a second language. An 11 s intro on every load taxed the daily habit the product is built on. |
| **ADR-35** | **The reader opens calm, and Check me judges fairly** (after an Impeccable critique, 24/40). It opens idle with two starts: *Start reading* and *Read aloud* (Check me on, then the 3-2-1); the countdown no longer starts on its own. Check me judges only from the line where it was switched on (`markFrom`); a mic error stops marking and is explained beside the controls until dismissed; Restart keeps judging while the mic is on; Listen switches Check me off. The result says "Check me heard N of M words" and that missed words are only a hint. The end screen opens at the top on "Well read" (question, then words, then the ways on), and the stage behind it is `inert`. The reading line is a one-line band behind the text. Keyboard: Space plays or pauses everywhere on the stage, ↑/↓ move a line, H hears the line, Esc pauses before it leaves. Branded not-found pages (`app/not-found.tsx`, `app/read/[passageId]/not-found.tsx`); the streamed status stays 200 (ADR-5). | Adult learners reading aloud in a second language were judged before they chose to be: red appeared on lines read before the mic was on, kept appearing after the mic was blocked, and "said … clearly" read as a verdict on their pronunciation. A calm start lets them pick speed and mode first; marking from where Check me started and a plain "it's a hint" keep the habit gentle (PRODUCT.md, principle 3). |
| **ADR-36** | **The Write page is a contribution to the library** (after an Impeccable critique, 26/40). Titled "Add a passage to the library", it says before writing that the passage joins the library for every reader (no personal details). Fields are "What about?" (with three tappable ideas per topic, `components/generate/ideas.ts`) and "Where in the world?"; Arabic input is right-to-left; a counter appears near the limit. A topic must be chosen (the last one is remembered). The writing card repeats the request, shows ruled lines inking in, says "still writing" after 12 s, counts the passage, and has *Stop writing* (aborts; the server refunds). Leaving mid-write returns to the form (an abort resets the state, so a page kept alive by Next.js isn't stuck). Try again resends the same request; a 400 marks the rejected field; no API key shows a resting card. The limit card says "at midnight" or "at 14:00 today" and offers passages other readers wrote. *Your passages* shows when each was written and whether it was read, *Write another like this*, and Undo after removing. | Readers typed angles without knowing the result becomes public, and the most distinctive fact of the page (every passage grows the shared library) was never said. Learners need plainer field names and ideas to start from. The wait gave no sense of progress or control, and a stuck card after leaving was a real bug. |

