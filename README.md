# Scroll & Speak

English reading and speaking practice, presented as an illuminated, leather-bound book. A passage scrolls like a teleprompter at your pace; you can listen to it, read it aloud while the browser checks which words it heard, save words to review later, and answer a question at the end.

**Live:** <https://scroll-speak-sand.vercel.app>

## Features

- **A curated library:** 8 topics and 32 passages, each with three vocabulary words (English meaning and Arabic translation) and a comprehension question.
- **Passages written for you:** pick a topic, and optionally a cultural angle and a region, and Google Gemini writes a new passage in the library's style (10 a day). The title and subject appear while it is being written. Every generated passage joins the shared library for all readers, labelled "AI-generated · from readers", with a Report button.
- **The reader:** a three-second countdown, then the text scrolls at 110, 140 or 170 words a minute, with the current word highlighted. You can pause, restart, scrub, change the text size, tap any word to hear it, or listen to the whole passage.
- **Check me:** read aloud, and the words the browser recognises are marked; words passed without being heard turn red and can be saved for practice.
- **My words:** saved words come back for review on a simple spaced-repetition schedule.
- **Progress:** a daily streak, a 12-week reading calendar, progress per topic, quiz results, and your reading history with "read again".
- **Optional accounts:** sign in with Google to keep your history, streak and words on every device. Everything works without an account.
- **For every screen and reader:** phones (with a bottom tab bar), tablets and desktop; light and dark themes; keyboard shortcuts; reduced-motion support; a Lighthouse accessibility score of 100 on every page.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router), React 19, TypeScript |
| Styling | Tailwind CSS 4, [shadcn/ui](https://ui.shadcn.com) on Base UI |
| AI | [AI SDK](https://ai-sdk.dev) with Google Gemini, with a lighter fallback model |
| Database | Postgres on [Neon](https://neon.tech), [Drizzle ORM](https://orm.drizzle.team) |
| Accounts | [Better Auth](https://www.better-auth.com) with Google sign-in |
| Daily quota | [Upstash Redis](https://upstash.com) |
| Speech | The browser's Web Speech API (speech synthesis and recognition) |
| Tests | Vitest (unit and API, with PGlite for Postgres) and Playwright (end to end) |
| Hosting | Vercel |

[`ARCHITECTURE.md`](ARCHITECTURE.md) explains the design and records every decision (ADRs).

## Getting started

You need Node.js 24 or later.

```bash
npm install
cp .env.example .env.local   # optional: see below
npm run dev
```

Open <http://localhost:3000>.

With no environment variables at all, the library, the reader, speech, My words and Progress all work. Each variable turns on one more part:

| Variables | Turns on |
| --- | --- |
| `GOOGLE_GENERATIVE_AI_API_KEY` | Writing new passages. Without it, the Write page says it isn't available. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` (or `KV_REST_API_URL`, `KV_REST_API_TOKEN`) | A daily quota shared by all server instances. Without them, it is counted in memory. |
| `DATABASE_URL` | The shared library of generated passages. |
| `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (and `DATABASE_URL`) | Sign-in with Google. Without all of them, no Sign in button appears. |

Optional tuning: `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`, `QUOTA_DAILY_LIMIT`, `QUOTA_DAILY_LIMIT_USER`, `QUOTA_IP_DAILY_LIMIT`, `QUOTA_TZ` and `QUOTA_IP_SALT`. [`.env.example`](.env.example) describes each one. All variables are server-only.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Applies database migrations (when `DATABASE_URL` is set), then builds for production |
| `npm start` | Serves the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates route types, then runs TypeScript |
| `npm test` | Unit and API tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) against a production build |
| `npm run test:smoke` | Read-only checks of the live site on desktop and a phone (`SMOKE_URL` to point elsewhere) |
| `npm run db:generate` | Writes a new SQL migration to `drizzle/` after a change to `src/db/schema.ts` |
| `npm run sample:passages` | Generates 10 passages from a running server into `samples/` for review |

The end-to-end tests run with a frozen clock and mocked speech and network, so they need no API key or database. Run `npx playwright install chromium` once before the first run. CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs every check on each pull request.

## Deploying

The site is built for Vercel:

1. Import the repository in Vercel.
2. Add the integrations: **Neon** (sets `DATABASE_URL`) and **Upstash Redis** (sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`).
3. Add `GOOGLE_GENERATIVE_AI_API_KEY` and a random `QUOTA_IP_SALT`.
4. For sign-in, create an OAuth client in Google Cloud (**APIs & Services → Credentials → OAuth client ID**, type Web application). Add the authorised redirect URI `https://<your-domain>/api/auth/callback/google`, and publish the app on the consent screen. Then add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `BETTER_AUTH_URL` (`https://<your-domain>`) and `BETTER_AUTH_SECRET`. Mark the secrets as Sensitive.
5. Deploy. The build applies any new migrations before building.

Sign-in works only on the address registered with Google, not on preview deployments.

## Privacy

- **Without an account,** your history, streak, saved words and settings stay in your browser (`localStorage`). To count the daily passages, the server sets one cookie with a random id and keeps a salted hash of your network address for a day.
- **With an account,** we keep your name, email address and profile picture from Google, plus your reading history, quiz answers and saved words. You can delete your account on the Progress page at any time; that deletes all of it at once.
- **Writing a passage** sends the topic, angle and region you choose to Google Gemini. The passage then joins the shared library, without your name.
- **Speech:** listening uses your device's voices. "Check me" uses the browser's speech recognition, which may send audio to the browser maker (Chrome sends it to Google). The microphone is used only after you press Check me.
- Fonts are served by the site itself; nothing is loaded from third-party font services.

The in-app [privacy page](https://scroll-speak-sand.vercel.app/privacy) says the same for readers.

## Browser support

The reader works in current Chrome, Edge, Safari and Firefox. Listening needs speech synthesis, which all of them have; voices vary by device. **Check me** needs speech recognition, which works best in Chrome and Edge, and needs HTTPS (or `localhost`) and microphone permission. Where it is missing, the app says so and everything else keeps working.

## Keyboard shortcuts (in the reader)

| Key | Action |
| --- | --- |
| `Space` | Pause or resume |
| `R` | Restart the passage |
| `Escape` | Close the reader or a dialog |
| `Enter` | Skip the opening animation |

## Project structure

```text
src/
├── app/           # Pages (library, reader, write, my words, progress, sign-in, privacy) and API routes
├── components/    # UI by area: home, reader, generate, words, account, layout
├── content/       # The curated library, its questions and topics (the source of truth)
├── db/            # Drizzle schema and connection
├── hooks/         # Teleprompter, speech, generation
└── lib/           # Teleprompter engine, AI generation and checks, quota, auth, history and sync
drizzle/           # SQL migrations
tests/             # unit/, api/ (Vitest) and e2e/ (Playwright)
legacy/index.html  # The original single-file app, kept for reference
```

## Adding a passage

Curated passages live in [`src/content/library.ts`](src/content/library.ts), and their questions in [`src/content/questions.ts`](src/content/questions.ts). A passage needs an `id` (a slug), a `title`, its `topicId` and `subtopicId`, the text in `paragraphs`, and three `vocabulary` entries with `term`, `definition` and `arabic`. `npm test` checks that every passage links to a real topic and subtopic, has Arabic translations and has a valid question. It also checks the number of passages, so update that count in [`tests/unit/content.test.ts`](tests/unit/content.test.ts) too.

## The original app

Scroll & Speak began as a single static HTML file. It is kept, unchanged and still working, in [`legacy/index.html`](legacy/index.html). The Next.js app is an upgrade of it, not a copy: same book, parchment and typography, with a new reader, generated passages, progress and accounts.
