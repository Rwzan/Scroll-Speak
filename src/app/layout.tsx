import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Amiri, Cinzel, Cormorant_Garamond, EB_Garamond } from "next/font/google";
import { AccountSync } from "@/components/account/AccountSync";
import { HydrationMarker } from "@/components/layout/HydrationMarker";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

// Same families as the legacy app, now self-hosted by next/font
// (no runtime request to Google Fonts).
const body = EB_Garamond({
  variable: "--font-body",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const display = Cormorant_Garamond({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["500", "600"],
  style: ["normal", "italic"],
});

const heading = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const arabic = Amiri({
  variable: "--font-amiri",
  subsets: ["arabic"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Scroll & Speak",
  description:
    "Read, listen and speak: English reading practice with a teleprompter, read-aloud and vocabulary.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: next-themes sets the theme class on <html> before React hydrates.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${body.variable} ${display.variable} ${heading.variable} ${arabic.variable} h-full antialiased`}
    >
      <head>
        {/* Before first paint: a returning reader gets the short intro, not the full book (BookIntro). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem("ss:intro-seen"))document.documentElement.setAttribute("data-intro-seen","")}catch(e){}`,
          }}
        />
      </head>
      <body className="flex min-h-full flex-col">
        <ThemeProvider>
          <MotionProvider>
            <TooltipProvider>
            {children}
            <HydrationMarker />
            <AccountSync />
            {/*
              Top-center, below the top bars: at the bottom a toast would cover the
              reader controls on every screen size (tested in speech.spec.ts).
            */}
            <Toaster
              position="top-center"
              offset={{ top: 84 }}
              mobileOffset={{ top: 84 }}
              duration={4200}
              style={{ "--width": "520px" } as CSSProperties}
              toastOptions={{
                classNames: {
                  toast: "cn-toast font-sans text-[17px]! leading-snug! page-frame! [--frame-bg:var(--popover)] bg-popover! text-popover-foreground! border-gold/50!",
                },
              }}
            />
            </TooltipProvider>
          </MotionProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
