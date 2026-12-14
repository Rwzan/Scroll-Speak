"use client";

import { createAuthClient } from "better-auth/react";
import { useSyncExternalStore } from "react";

/**
 * The account on the client (ADR-29): whether accounts are on, and who is
 * signed in, from /api/me once per page load. Better Auth's client is used
 * only to start the Google sign-in and to sign out.
 */

export type AccountUser = { id: string; name: string; email: string; image: string | null };
export type AccountState =
  | { status: "loading" }
  | { status: "off" }
  | { status: "signed-out" }
  | { status: "signed-in"; user: AccountUser };

const LOADING: AccountState = { status: "loading" };
let state: AccountState = LOADING;
let requested = false;
const listeners = new Set<() => void>();

function set(next: AccountState) {
  state = next;
  listeners.forEach((l) => l());
}

export function refreshAccount() {
  requested = true;
  return fetch("/api/me", { cache: "no-store" })
    .then((res) => (res.ok ? res.json() : null))
    .then((body: { enabled?: boolean; user?: AccountUser | null } | null) => {
      if (!body?.enabled) set({ status: "off" });
      else set(body.user ? { status: "signed-in", user: body.user } : { status: "signed-out" });
    })
    .catch(() => set({ status: "off" }));
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  if (!requested) void refreshAccount();
  return () => listeners.delete(onChange);
}

export function useAccount(): AccountState {
  return useSyncExternalStore(subscribe, () => state, () => LOADING);
}

export function readAccount(): AccountState {
  return state;
}

export function subscribeAccount(onChange: () => void) {
  return subscribe(onChange);
}

const authClient = createAuthClient();

/** Starts Google sign-in; comes back to `returnTo` afterwards. */
export async function signInWithGoogle(returnTo = "/") {
  const { error } = await authClient.signIn.social({ provider: "google", callbackURL: returnTo });
  if (error) throw new Error(error.message ?? "Sign-in failed");
}

export async function signOutOfAccount() {
  await authClient.signOut();
}
