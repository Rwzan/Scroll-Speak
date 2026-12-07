import type { Metadata } from "next";
import { Suspense } from "react";
import { GenerateForm } from "@/components/generate/GenerateForm";
import { MyPassagesList } from "@/components/generate/MyPassagesList";
import { BookFrame } from "@/components/layout/BookFrame";

export const metadata: Metadata = { title: "Write a passage · Scroll & Speak" };

/** /generate: ask the AI scribe for a new passage (ARCHITECTURE.md §3.5, Phase 6). */
export default function GeneratePage() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[960px] flex-col gap-9 px-4 py-7 sm:px-8 sm:py-9">
        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-[clamp(28px,4vw,38px)] leading-tight font-bold text-primary">
            Write a new passage
          </h1>
          <p className="max-w-[62ch] font-serif text-xl text-muted-foreground italic">
            Choose a topic and, if you like, an angle or a part of the world. The scribe writes a fresh passage in the
            library’s style, with words to learn and a question at the end.
          </p>
        </header>
        {/* useSearchParams (?topic=) needs a Suspense boundary. */}
        <Suspense>
          <GenerateForm />
        </Suspense>
        <MyPassagesList />
      </main>
    </BookFrame>
  );
}
