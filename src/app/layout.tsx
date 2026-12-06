import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Amiri, Cinzel, Cormorant_Garamond, EB_Garamond } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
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
    <html
      lang="en"
      className={`${body.variable} ${display.variable} ${heading.variable} ${arabic.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/*
          Top-center, below the reader's top bar: at the bottom a toast covers the
          reader controls (Play/Pause) on every screen size. Parchment look and
          4.2 s duration as in the legacy app's toast.
        */}
        <Toaster
          position="top-center"
          offset={{ top: 80 }}
          mobileOffset={{ top: 80 }}
          duration={4200}
          style={
            {
              "--normal-bg": "#f3e6c8",
              "--normal-text": "#2d1f16",
              "--normal-border": "rgba(122, 31, 43, 0.4)",
              "--border-radius": "6px",
              "--width": "520px", // legacy max width (phones use the full width)
            } as CSSProperties
          }
          toastOptions={{
            // "!" overrides Sonner's own 13px and shadow; the inset shadows draw the legacy inner frame.
            classNames: {
              toast:
                "cn-toast font-sans text-[17px]! leading-snug! shadow-[0_8px_30px_rgba(0,0,0,0.4),inset_0_0_0_4px_#f3e6c8,inset_0_0_0_5px_rgba(122,31,43,0.4)]!",
            },
          }}
        />
      </body>
    </html>
  );
}
