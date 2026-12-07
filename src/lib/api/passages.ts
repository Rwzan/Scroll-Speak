import "server-only";
import type { LanguageModel } from "ai";
import { isTopicId } from "@/content";
import { generatePassage } from "@/lib/ai/generate";
import { defaultModels } from "@/lib/ai/model";
import { defaultQuota, quotaHeaders, type Quota } from "@/lib/quota";
import { GenerateRequest } from "@/lib/schemas/passage";

/**
 * The passage API (ARCHITECTURE.md §2.3, §2.6), as factories so the tests can
 * pass a mock model and an in-memory quota. The route files use the defaults.
 */
export type PassageApiDeps = {
  /** Primary first, then the fallback (ADR-23). Empty without an API key. */
  models: () => LanguageModel[];
  quota: () => Quota;
  newId?: () => string;
};

const defaults: PassageApiDeps = { models: defaultModels, quota: defaultQuota };

/** Largest request body accepted: the fields are capped far below this. */
const MAX_BODY_BYTES = 4096;

export function createGenerateHandler(deps: PassageApiDeps = defaults) {
  return async function POST(req: Request): Promise<Response> {
    const body = await readJson(req);
    const parsed = GenerateRequest.safeParse(body);
    if (!parsed.success) {
      return error(400, "invalid_request", { issues: parsed.error.issues.map(({ path, message }) => ({ path, message })) });
    }
    const input = parsed.data;
    if (!isTopicId(input.topicId)) {
      return error(400, "invalid_request", { issues: [{ path: ["topicId"], message: "Unknown topic" }] });
    }

    const models = deps.models();
    if (models.length === 0) return error(503, "not_configured"); // no API key: nothing to count

    const quota = deps.quota();
    const reservation = await quota.reserve(req);
    if (!reservation.ok) {
      return error(429, "daily_limit", { resetAt: reservation.resetAt.toISOString() }, quotaHeaders(reservation));
    }

    const result = await generatePassage(input, models, { signal: req.signal, newId: deps.newId });
    if (!result.ok) {
      const after = await quota.refund(reservation);
      return error(502, result.error, {}, quotaHeaders(after));
    }
    return Response.json(result.passage, { headers: quotaHeaders(reservation) });
  };
}

export function createQuotaHandler(deps: Pick<PassageApiDeps, "quota"> = defaults) {
  return async function GET(req: Request): Promise<Response> {
    const state = await deps.quota().peek(req);
    return Response.json(
      { remaining: state.remaining, limit: state.limit, resetAt: state.resetAt.toISOString() },
      { headers: quotaHeaders(state) },
    );
  };
}

async function readJson(req: Request): Promise<unknown> {
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function error(status: number, code: string, extra: Record<string, unknown> = {}, headers?: Headers): Response {
  const h = headers ?? new Headers();
  h.set("Cache-Control", "no-store");
  return Response.json({ error: code, ...extra }, { status, headers: h });
}
