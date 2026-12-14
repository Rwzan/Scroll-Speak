"use client";

import { CloudIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";

const KEY = "ss:nudge-dismissed";
const noSubscribe = () => () => {};
const readDismissed = () => {
  try {
    return window.sessionStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * End screen, signed out only (§4.6): a quiet offer to keep the streak on
 * every device. Dismissed for the rest of the session with ×.
 */
export function SaveNudge() {
  const account = useAccount();
  const pathname = usePathname();
  const stored = useSyncExternalStore(noSubscribe, readDismissed, () => true);
  const [dismissed, setDismissed] = useState(false);
  if (account.status !== "signed-out" || stored || dismissed) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(KEY, "1");
    } catch {
      // storage blocked: hidden until the page reloads
    }
  };

  return (
    <aside
      aria-label="Keep your progress"
      className="flex items-center gap-3 rounded-lg border border-stage-line bg-stage-control/60 py-2.5 pr-2 pl-4 text-[16px]"
    >
      <CloudIcon className="size-5 shrink-0 text-gold" aria-hidden="true" />
      <p className="flex-1">
        Keep your streak and words on every device.{" "}
        <Link
          href={`/signin?next=${encodeURIComponent(pathname)}`}
          className="font-semibold text-burgundy underline-offset-4 hover:underline dark:text-gold-soft"
        >
          Sign in
        </Link>
      </p>
      <button
        type="button"
        aria-label="Not now"
        onClick={dismiss}
        className="grid size-9 shrink-0 place-items-center rounded-full text-stage-mute hover:bg-stage-line/40 hover:text-stage-ink"
      >
        <XIcon className="size-4" />
      </button>
    </aside>
  );
}
