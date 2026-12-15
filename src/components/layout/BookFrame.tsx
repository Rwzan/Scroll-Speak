import Image from "next/image";
import type { ReactNode } from "react";
import { ORNAMENT_ART } from "@/content";
import { cn } from "@/lib/utils";
import { SiteHeader } from "./SiteHeader";

function VineMargin({ side }: { side: "left" | "right" }) {
  const mirror = side === "right";
  return (
    <div
      aria-hidden="true"
      className={cn(
        "fixed inset-y-0 z-0 w-(--side) overflow-hidden bg-ornament border-ornament-line",
        side === "left" ? "left-0 border-r" : "right-0 border-l",
      )}
    >
      {/* Subtle repeating SVG fallback for ultra-narrow mobile margins */}
      <div className="ornament-column absolute inset-0 border-0! sm:opacity-25" />

      {/* Botanical vine scroll ornament on tablet & desktop margins */}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 hidden flex-col opacity-70 sm:flex dark:opacity-55",
          mirror && "-scale-x-100",
        )}
      >
        {[0, 1, 2].map((tile) => (
          <div key={tile} className={cn("relative h-1/3 w-full overflow-hidden", tile === 1 && "-scale-y-100")}>
            <Image
              src={ORNAMENT_ART.vineBorder}
              alt=""
              fill
              sizes="128px"
              className="artwork-paper scale-[1.35] object-contain object-center"
            />
          </div>
        ))}
      </div>

      {/* Inner gold hairline accent */}
      <div className="pointer-events-none absolute inset-y-0 inset-x-1.5 border-x border-gold/25" />
    </div>
  );
}

/**
 * The book around every non-reader page: two botanical ornament columns,
 * subtle ambient lighting, the header, and the page between them.
 */
export function BookFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background">
      <VineMargin side="left" />
      <VineMargin side="right" />

      {/* Ambient top illumination without affecting layout or width */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-(--side) top-0 z-0 h-96 bg-[radial-gradient(70%_100%_at_50%_0%,color-mix(in_srgb,var(--gold)_10%,transparent),transparent_72%)] dark:bg-[radial-gradient(70%_100%_at_50%_0%,color-mix(in_srgb,var(--burgundy)_14%,transparent),transparent_72%)]"
      />

      {/* pb below md: room for the bottom tab bar (SiteHeader) */}
      <div className="relative z-10 mx-(--side) min-h-screen max-md:pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <SiteHeader />
        {children}
      </div>
    </div>
  );
}
