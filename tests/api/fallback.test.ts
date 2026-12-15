import { APICallError } from "ai";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { generatePassage, isUnavailable } from "@/lib/ai/generate";
import { defaultModels } from "@/lib/ai/model";
import { createGenerateHandler } from "@/lib/api/passages";
import { createQuota, MemoryStore } from "@/lib/quota";
import { goodPassage, scriptedModel } from "./fixtures";

/** ADR-23: when the primary model is busy, the same request moves to the fallback. */

const overloaded = () =>
  new APICallError({
    message: "This model is currently experiencing high demand.",
    url: "https://generativelanguage.googleapis.com",
    requestBodyValues: {},
    statusCode: 503,
    isRetryable: true,
  });
const badRequest = () =>
  new APICallError({ message: "API key not valid", url: "https://x", requestBodyValues: {}, statusCode: 400, isRetryable: false });

const INPUT = { topicId: "nature", length: "standard" } as const;

beforeEach(() => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("fallback model", () => {
  it("an overloaded primary hands the same attempt to the fallback", async () => {
    const primary = scriptedModel(overloaded());
    const fallback = scriptedModel(goodPassage());
    const result = await generatePassage(INPUT, [primary, fallback]);
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    expect(primary.doGenerateCalls).toHaveLength(1); // not retried: left at once
    expect(fallback.doGenerateCalls).toHaveLength(1);
  });

  it("streamed (Phase 8): an overloaded primary still hands over, and a bad request does not", async () => {
    const previews: unknown[] = [];
    const primary = scriptedModel(overloaded());
    const fallback = scriptedModel(goodPassage());
    const result = await generatePassage(INPUT, [primary, fallback], { onPreview: (p) => previews.push(p) });
    expect(result).toMatchObject({ ok: true, attempts: 1 });
    expect(primary.doStreamCalls).toHaveLength(1);
    expect(fallback.doStreamCalls).toHaveLength(1);
    expect(previews.length).toBeGreaterThan(0);

    const refused = scriptedModel(badRequest());
    const unused = scriptedModel(goodPassage());
    expect(await generatePassage(INPUT, [refused, unused], { onPreview: () => {} })).toMatchObject({ ok: false });
    expect(unused.doStreamCalls).toHaveLength(0);
  });

  it("after switching, the second attempt stays on the fallback", async () => {
    const tooShort = { ...goodPassage(), paragraphs: ["Too short to use, though people admire blossoms that drift as a reminder."] };
    const primary = scriptedModel(overloaded());
    const fallback = scriptedModel(tooShort, goodPassage());
    const result = await generatePassage(INPUT, [primary, fallback]);
    expect(result).toMatchObject({ ok: true, attempts: 2 });
    expect(primary.doGenerateCalls).toHaveLength(1);
    expect(fallback.doGenerateCalls).toHaveLength(2);
  });

  it("a passage that fails the checks is retried on the same model, not the fallback", async () => {
    const tooShort = { ...goodPassage(), paragraphs: ["Too short to use, though people admire blossoms that drift as a reminder."] };
    const primary = scriptedModel(tooShort, goodPassage());
    const fallback = scriptedModel(goodPassage());
    expect(await generatePassage(INPUT, [primary, fallback])).toMatchObject({ ok: true, attempts: 2 });
    expect(fallback.doGenerateCalls).toHaveLength(0);
  });

  it("a request error (bad key) does not switch models", async () => {
    const primary = scriptedModel(badRequest());
    const fallback = scriptedModel(goodPassage());
    expect(await generatePassage(INPUT, [primary, fallback])).toMatchObject({ ok: false, error: "generation_failed" });
    expect(fallback.doGenerateCalls).toHaveLength(0);
  });

  it("both models busy: 502 and the quota is refunded", async () => {
    const quota = createQuota(new MemoryStore(), {
      limit: 10,
      ipLimit: 30,
      timeZone: "Asia/Riyadh",
      salt: "t",
      now: () => new Date(),
      secureCookie: true,
    });
    const POST = createGenerateHandler({ models: () => [scriptedModel(overloaded()), scriptedModel(overloaded())], quota: () => quota });
    const res = await POST(
      new Request("http://localhost/api/passages/generate", { method: "POST", body: JSON.stringify(INPUT) }),
    );
    expect(res.status).toBe(502);
    expect(res.headers.get("x-quota-remaining")).toBe("10");
  });

  it("stops when the time budget is spent", async () => {
    let t = 0;
    const primary = scriptedModel(overloaded());
    const fallback = scriptedModel(goodPassage());
    const result = await generatePassage(INPUT, [primary, fallback], { now: () => (t += 12_000) });
    expect(result.ok).toBe(false);
    expect(fallback.doGenerateCalls).toHaveLength(0);
  });
});

describe("isUnavailable", () => {
  it("busy, rate limited, server errors and timeouts: yes; request errors: no", () => {
    expect(isUnavailable(overloaded())).toBe(true);
    expect(isUnavailable(Object.assign(new Error("t"), { name: "TimeoutError" }))).toBe(true);
    expect(isUnavailable(badRequest())).toBe(false);
    expect(isUnavailable(new Error("schema"))).toBe(false);
  });
});

describe("defaultModels", () => {
  const ids = (env: Record<string, string>) => defaultModels(env as NodeJS.ProcessEnv).map((m) => (typeof m === "string" ? m : m.modelId));

  it("primary then fallback by default; none without a key", () => {
    expect(ids({ GOOGLE_GENERATIVE_AI_API_KEY: "k" })).toEqual(["gemini-3.8-flash", "gemini-3.5-flash-lite"]);
    expect(ids({})).toEqual([]);
  });

  it("both can be overridden, and the fallback turned off", () => {
    expect(ids({ GOOGLE_GENERATIVE_AI_API_KEY: "k", GEMINI_MODEL: "a", GEMINI_FALLBACK_MODEL: "b" })).toEqual(["a", "b"]);
    expect(ids({ GOOGLE_GENERATIVE_AI_API_KEY: "k", GEMINI_FALLBACK_MODEL: "none" })).toEqual(["gemini-3.8-flash"]);
    expect(ids({ GOOGLE_GENERATIVE_AI_API_KEY: "k", GEMINI_MODEL: "gemini-3.5-flash-lite" })).toEqual(["gemini-3.5-flash-lite"]);
  });
});
