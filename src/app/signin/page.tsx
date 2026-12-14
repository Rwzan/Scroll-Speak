import type { Metadata } from "next";
import { Suspense } from "react";
import { SignInCard } from "@/components/account/SignInCard";
import { BookFrame } from "@/components/layout/BookFrame";

export const metadata: Metadata = { title: "Sign in · Scroll & Speak", robots: { index: false } };

/** /signin: optional. Signing in only adds syncing (ARCHITECTURE.md §4). */
export default function SignInPage() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[560px] flex-col gap-7 px-4 py-9 sm:px-8">
        <header className="flex flex-col gap-2">
          <h1 className="font-heading text-[clamp(28px,4vw,36px)] leading-tight font-bold text-primary">Sign in</h1>
          <p className="font-serif text-xl text-muted-foreground italic">
            It’s optional: the whole library works without an account.
          </p>
        </header>
        {/* useSearchParams (?next=) needs a Suspense boundary. */}
        <Suspense>
          <SignInCard />
        </Suspense>
      </main>
    </BookFrame>
  );
}
