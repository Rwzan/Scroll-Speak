import type { Metadata } from "next";
import { BookFrame } from "@/components/layout/BookFrame";
import { MyWords } from "@/components/words/MyWords";

export const metadata: Metadata = { title: "My words · Scroll & Speak" };

export default function WordsPage() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[1200px] flex-col gap-6 px-4 py-8 sm:px-8 sm:py-10">
        <header className="flex flex-col gap-1">
          <h1 className="font-heading text-[clamp(30px,4vw,40px)] leading-tight font-bold text-primary">My words</h1>
          <p className="text-lg text-muted-foreground">
            Words you saved while reading. Review them a little each day: the ones you know come back less often.
          </p>
        </header>
        <MyWords />
      </main>
    </BookFrame>
  );
}
