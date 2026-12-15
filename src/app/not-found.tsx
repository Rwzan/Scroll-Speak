import type { Metadata } from "next";
import Link from "next/link";
import { BookFrame } from "@/components/layout/BookFrame";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Page not found · Scroll & Speak" };

/** Any unknown address: in the book, with the way home. */
export default function NotFound() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[560px] flex-col items-center gap-5 px-4 py-20 text-center sm:px-8">
        <h1 className="font-heading text-[clamp(28px,4vw,36px)] leading-tight font-bold text-balance text-primary">
          This page isn’t in the book
        </h1>
        <p className="text-lg text-pretty text-muted-foreground">The address may be mistyped, or the page has moved.</p>
        <Link
          href="/"
          className={cn(buttonVariants(), "seal h-12 rounded-full px-6 font-heading text-[15px] tracking-wide")}
        >
          Back to the library
        </Link>
      </main>
    </BookFrame>
  );
}
