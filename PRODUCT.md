# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Arabic-speaking adults learning English on their own (self-study), on a phone or a laptop, in short sessions. Most read without a teacher, so the app has to explain itself and keep them coming back.

## Product Purpose

Scroll & Speak is English reading and speaking practice. A passage scrolls like a teleprompter at the reader's pace once they choose to start (Start reading, or Read aloud with Check me); they can listen to it, read it aloud while the browser checks which words it heard, save words, and answer a question at the end.

A good session leaves the reader having:
- understood what they read (the comprehension question),
- read aloud more fluently (Check me, reading speed),
- learned something new about the world (every passage teaches a fact or a culture),
- kept a daily habit (streak, Progress).

## Positioning

Reading practice presented as an illuminated, leather-bound book: a teleprompter you read aloud to, not a quiz app or a flashcard deck. The library grows from its readers: passages any reader asks the AI to write join the shared library for everyone, labelled as AI-generated.

## Operating Context

Self-study, alone, often on a phone; sometimes reading aloud in a quiet room with the microphone on. Sessions are a few minutes: open, read one passage (or "Surprise me"), answer the question, maybe review saved words.

## Capabilities and Constraints

- Curated library: 8 topics, 32 passages, each with three vocabulary words (English meaning + Arabic translation) and a comprehension question.
- AI passages (Google Gemini): topic, optional cultural angle and region, three lengths; 10 a day per person. They join the shared library with a Report button.
- Reader: countdown, scrolling at 110/140/170 words a minute, current-line highlight on a reading band, pause/restart/scrub, text size, tap a word to hear it, listen to the passage, Check me (speech recognition; missed words in red).
- My words: saved words with spaced-repetition review.
- Progress (`/account`): streaks, calendar, per-topic progress, quiz results, history.
- Optional Google accounts sync history and words; everything works without an account.
- Speech depends on the browser (recognition works best in Chrome and Edge).
- Not built, by the owner's decision: email sign-in links, translation of tapped/saved words.
- Stack is fixed: Next.js 16, React 19, Tailwind CSS 4, shadcn/ui on Base UI (see ARCHITECTURE.md).

## Brand Commitments

- Name: Scroll & Speak.
- Keep the identity, open to evolution: the leather-bound book, parchment and gold, burgundy seal, Cinzel and Garamond type, the vine and rosette ornaments, and Arabic set in Amiri (right to left). The legacy app (`legacy/index.html`) supplies identity and intent, not the target: every change should be an upgrade, not a copy.
- AI-generated content is always labelled as such.

## Evidence on Hand

- Real content: `src/content/library.ts` (32 passages), `src/content/questions.ts`.
- Live site: https://scroll-speak-sand.vercel.app
- Early tester feedback (chat screenshots) led to: holding the last line before the end, a tap-a-word tip, red for missed words.
- No testimonials, usage numbers or press yet: don't invent them.

## Product Principles

1. Reading comes first: nothing competes with the passage while it is on the stage.
2. Every session should teach something: a fact, a word, a culture.
3. Encourage the habit gently: streaks and progress reward, never shame.
4. Works for everyone without an account; signing in only adds syncing.
5. Honest about AI: label it, let readers report it.

## Accessibility & Inclusion

Lighthouse accessibility 100 on every page (light and dark); WCAG AA contrast in both themes; keyboard shortcuts in the reader; reduced-motion support; Arabic marked `lang="ar"` `dir="rtl"`. Speech features degrade with a message where the browser lacks them.
