import type { Metadata } from "next";
import { Suspense } from "react";
import { GenerateForm } from "@/components/generate/GenerateForm";
import { MyPassagesList } from "@/components/generate/MyPassagesList";
import { BookFrame } from "@/components/layout/BookFrame";

export const metadata: Metadata = { title: "Add a passage · Scroll & Speak" };

/** /generate: add a passage to the shared library, written by the AI scribe (ARCHITECTURE.md §3.5, ADR-36). */
export default function GeneratePage() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[960px] flex-col gap-9 px-4 py-7 sm:px-8 sm:py-9">
        {/* The lead text under the heading changes with the form's state (in GenerateForm). */}
        <h1 className="-mb-4 font-heading text-[clamp(28px,4vw,38px)] leading-tight font-bold text-balance text-primary">
          Add a passage to the library
        </h1>
        {/* useSearchParams (?topic=, ?subject=, ?region=) needs a Suspense boundary. */}
        <Suspense>
          <GenerateForm />
        </Suspense>
        <MyPassagesList />
      </main>
    </BookFrame>
  );
}
