import type { Metadata } from "next";
import { ProgressOverview } from "@/components/account/ProgressOverview";
import { BookFrame } from "@/components/layout/BookFrame";

export const metadata: Metadata = { title: "Progress · Scroll & Speak" };

/** /account: the reader's progress and history; the account, if signed in. Works without one. */
export default function AccountPage() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[1000px] flex-col gap-6 px-4 py-8 sm:px-8 sm:py-10">
        <header className="flex flex-col gap-1">
          <h1 className="font-heading text-[clamp(30px,4vw,40px)] leading-tight font-bold text-primary">Your progress</h1>
          <p className="text-lg text-muted-foreground">Every passage you’ve finished, your streaks and your answers.</p>
        </header>
        <ProgressOverview />
      </main>
    </BookFrame>
  );
}
