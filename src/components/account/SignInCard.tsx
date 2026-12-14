"use client";

import { BookMarkedIcon, FlameIcon, LaptopIcon, SmartphoneIcon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { signInWithGoogle, useAccount } from "@/lib/account";

/** Only paths on this site: never send someone to another site after signing in. */
function safeNext(raw: string | null): string {
  return raw && raw.startsWith("/") && !raw.startsWith("//") && !raw.startsWith("/signin") ? raw : "/";
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className="size-5">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

const BENEFITS = [
  { Icon: FlameIcon, text: "Your streak and this week’s reading" },
  { Icon: BookMarkedIcon, text: "Your saved words and their review schedule" },
  { Icon: SmartphoneIcon, text: "The same on your phone, tablet and computer" },
];

export function SignInCard() {
  const next = safeNext(useSearchParams().get("next"));
  const account = useAccount();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const google = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await signInWithGoogle(next); // the browser leaves for Google
    } catch {
      setBusy(false);
      setFailed(true);
    }
  };

  if (account.status === "off") {
    return (
      <p className="font-serif text-xl text-muted-foreground italic">
        Accounts aren’t available right now. Everything still works without one.{" "}
        <Link href="/" className="text-primary not-italic underline-offset-4 hover:underline">
          Back to the library
        </Link>
      </p>
    );
  }

  if (account.status === "signed-in") {
    return (
      <p className="font-serif text-xl italic">
        You’re signed in as {account.user.name}.{" "}
        <Link href={next} className="text-primary not-italic underline-offset-4 hover:underline">
          Continue
        </Link>
      </p>
    );
  }

  return (
    <div className="page-frame flex flex-col gap-6 rounded-lg border border-border bg-card p-6 [--frame-bg:var(--card)] sm:p-8">
      <div className="flex flex-col gap-3">
        <p className="font-heading text-lg font-semibold">Keep on every device:</p>
        <ul className="flex flex-col gap-2.5">
          {BENEFITS.map(({ Icon, text }) => (
            <li key={text} className="flex items-center gap-3 text-[17px]">
              <Icon className="size-5 shrink-0 text-gold" aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
        <p className="flex items-center gap-3 text-[17px] text-muted-foreground">
          <LaptopIcon className="size-5 shrink-0 text-gold" aria-hidden="true" />
          What you read before signing in comes with you.
        </p>
      </div>

      <Button
        onClick={google}
        disabled={busy || account.status === "loading"}
        variant="outline"
        className="h-13 gap-3 rounded-full border-border bg-background px-6 text-[17px] font-medium"
      >
        <GoogleMark />
        {busy ? "Opening Google…" : "Continue with Google"}
      </Button>
      {failed && (
        <p role="alert" className="-mt-3 text-center text-base text-destructive">
          Google sign-in couldn’t start. Please try again.
        </p>
      )}

      <div className="flex flex-col items-center gap-2 text-center">
        <Link href={next} className="font-heading text-[15px] tracking-wide text-primary underline-offset-4 hover:underline">
          Continue without an account
        </Link>
        <p className="max-w-[46ch] text-sm text-muted-foreground">
          We keep your name, email and picture from Google, and your reading history and words.{" "}
          <Link href="/privacy" className="underline underline-offset-4">
            Privacy
          </Link>
        </p>
      </div>
    </div>
  );
}
