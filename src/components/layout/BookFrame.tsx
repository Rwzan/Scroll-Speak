import type { ReactNode } from "react";
import { SiteHeader } from "./SiteHeader";

/**
 * The book around every non-reader page: two ornament columns, the header,
 * and the page between them.
 */
export function BookFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen bg-background">
      <div aria-hidden="true" className="ornament-column fixed inset-y-0 left-0 z-0" />
      <div aria-hidden="true" className="ornament-column fixed inset-y-0 right-0 z-0" />
      {/* pb on phones: room for the bottom tab bar (SiteHeader) */}
      <div className="relative z-10 mx-(--side) min-h-screen max-sm:pb-[calc(4rem+env(safe-area-inset-bottom))]">
        <SiteHeader />
        {children}
      </div>
    </div>
  );
}
