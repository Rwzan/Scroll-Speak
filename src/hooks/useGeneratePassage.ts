"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Passage, type GenerateRequest } from "@/lib/schemas/passage";

/** What the generate form needs from /api/passages/* (ARCHITECTURE.md §3.5). */

export type Quota = { remaining: number; limit: number; resetAt: string };

export type GenerateProblem =
  | "daily_limit"
  | "generation_failed"
  | "not_configured"
  | "invalid_request"
  /** The server could not be reached, or answered with something unexpected. */
  | "network";

export type GenerateState =
  | { status: "idle" }
  | { status: "writing" }
  | { status: "error"; problem: GenerateProblem; resetAt?: string };

function quotaFrom(headers: Headers): Quota | null {
  const limit = Number(headers.get("x-quota-limit"));
  const remaining = Number(headers.get("x-quota-remaining"));
  const resetAt = headers.get("x-quota-reset");
  return headers.has("x-quota-limit") && resetAt && Number.isFinite(limit) && Number.isFinite(remaining)
    ? { limit, remaining, resetAt }
    : null;
}

export function useGeneratePassage() {
  const [state, setState] = useState<GenerateState>({ status: "idle" });
  const [quota, setQuota] = useState<Quota | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // What is left today, before generating anything.
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/passages/quota", { signal: controller.signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: Quota | null) => {
        if (body && typeof body.remaining === "number") setQuota(body);
      })
      .catch(() => {}); // the form still works without the counter
    return () => controller.abort();
  }, []);

  // Leaving the page cancels a request in flight (the server refunds it).
  useEffect(() => () => abortRef.current?.abort(), []);

  /** Resolves to the passage, or null (the state says why). */
  const generate = useCallback(async (input: GenerateRequest): Promise<Passage | null> => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setState({ status: "writing" });
    try {
      const res = await fetch("/api/passages/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      const fresh = quotaFrom(res.headers);
      if (fresh) setQuota(fresh);
      const body = await res.json().catch(() => null);

      if (res.ok) {
        const parsed = Passage.safeParse(body); // checked again on the client
        if (parsed.success) {
          setState({ status: "idle" });
          return parsed.data;
        }
        setState({ status: "error", problem: "network" });
        return null;
      }
      if (res.status === 429) {
        setState({ status: "error", problem: "daily_limit", resetAt: body?.resetAt });
        setQuota((q) => (q ? { ...q, remaining: 0 } : q));
      } else if (res.status === 400) {
        setState({ status: "error", problem: "invalid_request" });
      } else if (res.status === 503 && body?.error === "not_configured") {
        setState({ status: "error", problem: "not_configured" });
      } else if (res.status === 502) {
        setState({ status: "error", problem: "generation_failed" });
      } else {
        setState({ status: "error", problem: "network" });
      }
      return null;
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return null;
      setState({ status: "error", problem: "network" });
      return null;
    }
  }, []);

  const reset = useCallback(() => setState({ status: "idle" }), []);

  return { state, quota, generate, reset };
}
