"use client";

import { useEffect } from "react";
import { useAccount } from "@/lib/account";
import { startSync } from "@/lib/history";

/** Mounted once in the layout: syncs history and words while someone is signed in (ADR-30). */
export function AccountSync() {
  const account = useAccount();
  const signedIn = account.status === "signed-in";
  useEffect(() => (signedIn ? startSync() : undefined), [signedIn]);
  return null;
}
