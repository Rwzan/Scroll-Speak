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

/** What the scribe has written so far: the title, then the subject. */
export type WritingPreview = { title?: string; subject?: string };

export type GenerateState =
  | { status: "idle" }
  | { status: "writing"; preview?: WritingPreview }
  | { status: "error"; problem: GenerateProblem; resetAt?: string; fields?: GenerateField[] };

/** Form fields the server can reject (400 issues), to mark them in the form. */
export type GenerateField = "subject" | "region" | "topicId" | "length";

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

  /** What is left today (on arrival, and again after a stopped passage was given back). */
  const loadQuota = useCallback((signal?: AbortSignal) => {
    fetch("/api/passages/quota", { signal, cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: Quota | null) => {
        if (body && typeof body.remaining === "number") setQuota(body);
      })
      .catch(() => {}); // the form still works without the counter
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadQuota(controller.signal);
    return () => controller.abort();
  }, [loadQuota]);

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
        // A stream: the title and subject arrive first (Phase 8). Errors before writing are plain JSON.
        headers: { "content-type": "application/json", accept: "application/x-ndjson" },
        body: JSON.stringify(input),
        signal: controller.signal,
      });
      const fresh = quotaFrom(res.headers);
      if (fresh) setQuota(fresh);

      if (res.ok && res.body && res.headers.get("content-type")?.includes("application/x-ndjson")) {
        return await readStream(res.body, (event) => {
          if (event.type === "preview") setState({ status: "writing", preview: { title: event.title, subject: event.subject } });
          if (event.type === "error") {
            setQuota((q) => (q && typeof event.remaining === "number" ? { ...q, remaining: event.remaining } : q));
          }
        }).then((passage) => {
          if (passage) setState({ status: "idle" });
          else setState({ status: "error", problem: "generation_failed" });
          return passage;
        });
      }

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
        const fields = Array.isArray(body?.issues)
          ? body.issues
              .map((i: { path?: unknown[] }) => i?.path?.[0])
              .filter((p: unknown): p is GenerateField => p === "subject" || p === "region" || p === "topicId" || p === "length")
          : [];
        setState({ status: "error", problem: "invalid_request", fields });
      } else if (res.status === 503 && body?.error === "not_configured") {
        setState({ status: "error", problem: "not_configured" });
      } else if (res.status === 502) {
        setState({ status: "error", problem: "generation_failed" });
      } else {
        setState({ status: "error", problem: "network" });
      }
      return null;
    } catch (error) {
      // Stopped by the reader, or the page was left: back to the form, never a frozen "writing" card
      // (Next.js keeps a left page's state for when the reader comes back, ADR-6).
      if ((error as Error)?.name === "AbortError") {
        setState({ status: "idle" });
        return null;
      }
      setState({ status: "error", problem: "network" });
      return null;
    }
  }, []);

  const reset = useCallback(() => setState({ status: "idle" }), []);

  /** "Stop writing": cancels the request; the server gives the passage back (it isn't counted). */
  const cancel = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setState({ status: "idle" });
    window.setTimeout(() => loadQuota(), 400); // the server refunds it once the request is gone
  }, [loadQuota]);

  return { state, quota, generate, reset, cancel };
}

type StreamEvent =
  | { type: "preview"; title?: string; subject?: string }
  | { type: "passage"; passage: unknown }
  | { type: "error"; error: string; remaining?: number };

/**
 * Reads the generate stream line by line; resolves to the passage, or null
 * if the server reported an error or the stream ended without a passage.
 */
async function readStream(body: ReadableStream<Uint8Array>, onEvent: (event: StreamEvent) => void): Promise<Passage | null> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let passage: Passage | null = null;
  const handle = (line: string) => {
    if (!line.trim()) return;
    let event: StreamEvent;
    try {
      event = JSON.parse(line);
    } catch {
      return;
    }
    if (event.type === "passage") {
      const parsed = Passage.safeParse(event.passage); // checked again on the client
      if (parsed.success) passage = parsed.data;
    }
    onEvent(event);
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    lines.forEach(handle);
  }
  handle(buffer);
  return passage;
}
