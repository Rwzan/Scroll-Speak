import { ArrowRightIcon, FeatherIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { ORNAMENT_ART } from "@/content";

/** Under the library: the way to a new, AI-written passage. */
export function WriteInvite() {
  return (
    <Link
      href="/generate"
      className="page-frame group relative flex items-center gap-4 overflow-hidden rounded-xl border border-border bg-card p-4 transition-all duration-300 [--frame-bg:var(--card)] hover:-translate-y-0.5 hover:border-gold hover:shadow-[0_12px_30px_-18px_color-mix(in_srgb,var(--gold)_45%,transparent)] sm:p-5"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-4 -bottom-6 h-36 w-56 opacity-[0.16] transition-opacity duration-300 select-none group-hover:opacity-[0.26] dark:opacity-[0.2] dark:group-hover:opacity-[0.3]"
      >
        <Image
          src={ORNAMENT_ART.scrollCrest}
          alt=""
          fill
          sizes="224px"
          className="artwork-paper artwork-feather object-contain"
        />
      </div>

      <span className="relative z-10 grid size-12 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_3px_var(--card),0_0_0_4px_var(--gold)] transition-transform duration-300 group-hover:scale-105">
        <FeatherIcon className="size-5" aria-hidden="true" />
      </span>
      <span className="relative z-10 flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="font-heading text-lg font-semibold transition-colors group-hover:text-primary">Write a new passage</b>
        <span className="font-serif text-[17px] text-muted-foreground italic">
          Pick a topic and a cultural angle, and the AI scribe writes one for you.
        </span>
      </span>
      <ArrowRightIcon className="relative z-10 size-5 shrink-0 text-gold transition-transform duration-200 group-hover:translate-x-1" aria-hidden="true" />
    </Link>
  );
}
