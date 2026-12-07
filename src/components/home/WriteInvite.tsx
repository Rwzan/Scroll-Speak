import { ArrowRightIcon, FeatherIcon } from "lucide-react";
import Link from "next/link";

/** Under the library: the way to a new, AI-written passage. */
export function WriteInvite() {
  return (
    <Link
      href="/generate"
      className="page-frame group flex items-center gap-4 rounded-lg border border-border bg-card p-4 transition-colors [--frame-bg:var(--card)] hover:border-gold sm:p-5"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_3px_var(--card),0_0_0_4px_var(--gold)]">
        <FeatherIcon className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-heading text-lg font-semibold group-hover:text-primary">Write a new passage</b>
        <span className="font-serif text-[17px] text-muted-foreground italic">
          Pick a topic and a cultural angle, and the AI scribe writes one for you.
        </span>
      </span>
      <ArrowRightIcon className="size-5 shrink-0 text-gold transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
