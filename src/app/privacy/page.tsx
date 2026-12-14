import type { Metadata } from "next";
import { BookFrame } from "@/components/layout/BookFrame";

export const metadata: Metadata = { title: "Privacy · Scroll & Speak" };

const SECTIONS = [
  {
    title: "Without an account",
    body: [
      "Your reading history, streak, saved words and settings stay in this browser (localStorage). We don’t receive them.",
      "To count the 10 new passages a day, we set one cookie with a random id, and keep a salted hash of your network address for a day. Neither is linked to you.",
    ],
  },
  {
    title: "With an account (optional)",
    body: [
      "From Google we keep only your name, email address and profile picture.",
      "We store your reading history, quiz answers and saved words, so they’re the same on every device you sign in on.",
      "You can delete your account from the account menu at any time. That deletes your account, history and words from our servers at once.",
    ],
  },
  {
    title: "Passages you generate",
    body: [
      "The topic, angle and region you choose are sent to Google Gemini to write the passage.",
      "Every generated passage joins the shared library, where other readers can read it. Your name is never shown with it.",
      "Reports are counted per network (a salted hash), so we can hide a passage that several people report.",
    ],
  },
  {
    title: "Microphone and voice",
    body: [
      "“Check me” uses your browser’s own speech recognition, and “Listen” uses its voices. Scroll & Speak never receives or stores your voice; your browser may use its maker’s speech service.",
    ],
  },
];

export default function PrivacyPage() {
  return (
    <BookFrame>
      <main className="mx-auto flex w-full max-w-[720px] flex-col gap-7 px-4 py-9 sm:px-8">
        <h1 className="font-heading text-[clamp(28px,4vw,36px)] leading-tight font-bold text-primary">Privacy</h1>
        {SECTIONS.map((s) => (
          <section key={s.title} className="flex flex-col gap-2.5">
            <h2 className="font-heading text-xl font-semibold">{s.title}</h2>
            {s.body.map((p) => (
              <p key={p} className="text-[17px] leading-relaxed text-muted-foreground">
                {p}
              </p>
            ))}
          </section>
        ))}
      </main>
    </BookFrame>
  );
}
