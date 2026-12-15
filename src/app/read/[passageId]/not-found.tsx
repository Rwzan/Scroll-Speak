import { FeatherIcon, LibraryIcon } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const link = cn(buttonVariants({ variant: "outline" }), "h-12 gap-2 rounded-full px-6 font-heading text-[15px] tracking-wide");

/** /read/{unknown}: on the reading stage, with a way back (not the framework's bare 404). */
export default function PassageNotFound() {
  return (
    <section
      aria-labelledby="passage-not-found"
      className="fixed inset-0 z-30 grid place-items-center bg-[radial-gradient(120%_90%_at_50%_38%,var(--stage),var(--stage-deep)_72%)] p-6 text-stage-ink"
    >
      <div aria-hidden="true" className="ornament-column absolute inset-y-0 left-0 opacity-85" />
      <div aria-hidden="true" className="ornament-column absolute inset-y-0 right-0 opacity-85" />
      <div className="relative flex max-w-md flex-col items-center gap-4 text-center">
        <h1 id="passage-not-found" className="font-heading text-3xl font-bold text-balance text-burgundy dark:text-gold-soft">
          This passage isn’t in the library
        </h1>
        <p className="font-sans text-lg text-pretty text-stage-mute">
          The link may be mistyped, or the passage was removed. There are plenty more to read.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/" className={cn(link, "seal border-transparent bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground hover:brightness-110")}>
            <LibraryIcon className="size-4" aria-hidden="true" /> Back to the library
          </Link>
          <Link href="/generate" className={cn(link, "border-stage-line bg-transparent text-stage-ink hover:border-gold hover:bg-transparent")}>
            <FeatherIcon className="size-4" aria-hidden="true" /> Write a passage
          </Link>
        </div>
      </div>
    </section>
  );
}
