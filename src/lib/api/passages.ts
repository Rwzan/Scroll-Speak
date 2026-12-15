import "server-only";
import type { LanguageModel } from "ai";
import { z } from "zod";
import { isTopicId } from "@/content";
import { defaultDb, type Db } from "@/db";
import { generatePassage, type Preview } from "@/lib/ai/generate";
import { defaultModels } from "@/lib/ai/model";
import { userFromRequest } from "@/lib/auth";
import { listSharedPassages, REPORT_REASONS, reportPassage, sharePassage } from "@/lib/community";
import { isGeneratedId } from "@/lib/my-passages";
import { defaultQuota, networkKey, quotaHeaders, visitorKey, type Quota, type Reservation } from "@/lib/quota";
import { GenerateRequest, type Passage } from "@/lib/schemas/passage";

/**
 * The passage API (ARCHITECTURE.md §2.3, §2.6, ADR-28), as factories so the
 * tests can pass a mock model, an in-memory quota and an in-memory database.
 * The route files use the defaults.
 */
export type PassageApiDeps = {
  /** Primary first, then the fallback (ADR-23). Empty without an API key. */
  models: () => LanguageModel[];
  quota: () => Quota;
  /** The shared library, or null without a database. Omitted: nothing is shared. */
  db?: () => Db | null;
  /** The signed-in user's id, or null (ADR-29). Omitted: everyone is signed out. */
  userId?: (req: Request) => Promise<string | null>;
  newId?: () => string;
};

const defaults: PassageApiDeps = {
  models: defaultModels,
  quota: defaultQuota,
  db: defaultDb,
  userId: async (req) => (await userFromRequest(req))?.id ?? null,
};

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
    const userId = (await deps.userId?.(req)) ?? null;
    const reservation = await quota.reserve(req, userId);
    if (!reservation.ok) {
      return error(429, "daily_limit", { resetAt: reservation.resetAt.toISOString() }, quotaHeaders(reservation));
    }

    // Into the shared library for every reader. If that fails, the reader still gets the passage.
    const share = async (passage: Passage): Promise<boolean> => {
      const db = deps.db?.();
      if (!db) return false;
      try {
        await sharePassage(db, passage, visitorKey(req), userId);
        return true;
      } catch (e) {
        console.error("[library] could not share a passage:", e instanceof Error ? e.message : e);
        return false;
      }
    };

    if (req.headers.get("accept")?.includes(NDJSON)) return streamed(req, input, models, deps, quota, reservation, share);

    const result = await generatePassage(input, models, { signal: req.signal, newId: deps.newId });
    if (!result.ok) {
      const after = await quota.refund(reservation);
      return error(502, result.error, {}, quotaHeaders(after));
    }
    const headers = quotaHeaders(reservation);
    if (await share(result.passage)) headers.set("X-Shared", "1");
    return Response.json(result.passage, { headers });
  };
}

const NDJSON = "application/x-ndjson";

/** A streamed answer to the generate request: one JSON object per line. */
export type GenerateEvent =
  | ({ type: "preview" } & Preview)
  | { type: "passage"; passage: Passage; shared: boolean }
  | { type: "error"; error: "generation_failed" | "generation_invalid"; remaining: number };

/**
 * Phase 8: with Accept: application/x-ndjson, the title and subject are sent
 * as soon as the model has written them ("preview" lines), then the passage,
 * or an error after the refund. Errors found before writing starts (400, 429,
 * 503) are ordinary JSON answers, as without streaming.
 */
function streamed(
  req: Request,
  input: GenerateRequest,
  models: LanguageModel[],
  deps: PassageApiDeps,
  quota: Quota,
  reservation: Reservation,
  share: (passage: Passage) => Promise<boolean>,
): Response {
  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: GenerateEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}
`));
        } catch {
          // the reader left; generation is cancelled through req.signal
        }
      };
      try {
        const result = await generatePassage(input, models, {
          signal: req.signal,
          newId: deps.newId,
          onPreview: (preview) => send({ type: "preview", ...preview }),
        });
        if (result.ok) {
          send({ type: "passage", passage: result.passage, shared: await share(result.passage) });
        } else {
          const after = await quota.refund(reservation);
          send({ type: "error", error: result.error, remaining: after.remaining });
        }
      } finally {
        try {
          controller.close();
        } catch {
          // already closed by a disconnect
        }
      }
    },
  });
  const headers = quotaHeaders(reservation);
  headers.set("Content-Type", `${NDJSON}; charset=utf-8`);
  headers.set("X-Accel-Buffering", "no");
  return new Response(body, { headers });
}

export function createQuotaHandler(deps: Pick<PassageApiDeps, "quota" | "userId"> = defaults) {
  return async function GET(req: Request): Promise<Response> {
    const state = await deps.quota().peek(req, (await deps.userId?.(req)) ?? null);
    return Response.json(
      { remaining: state.remaining, limit: state.limit, resetAt: state.resetAt.toISOString() },
      { headers: quotaHeaders(state) },
    );
  };
}

/** GET /api/library: the shared passages (newest first, metadata only). Same for everyone, so cacheable. */
export function createLibraryHandler(deps: Pick<PassageApiDeps, "db"> = defaults) {
  return async function GET(): Promise<Response> {
    const db = deps.db?.();
    if (!db) return Response.json({ passages: [] }, { headers: { "Cache-Control": "no-store" } });
    try {
      const passages = await listSharedPassages(db);
      return Response.json(
        { passages },
        { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=300" } },
      );
    } catch (e) {
      console.error("[library] could not list passages:", e instanceof Error ? e.message : e);
      return error(503, "library_unavailable");
    }
  };
}

const ReportRequest = z.object({ reason: z.enum(REPORT_REASONS) });

/** POST /api/passages/{id}/report { reason }: one report per network; enough of them hide the passage. */
export function createReportHandler(deps: Pick<PassageApiDeps, "db"> = defaults) {
  return async function POST(req: Request, id: string): Promise<Response> {
    if (!isGeneratedId(id)) return error(404, "not_found");
    const parsed = ReportRequest.safeParse(await readJson(req));
    if (!parsed.success) return error(400, "invalid_request");
    const db = deps.db?.();
    if (!db) return error(404, "not_found");
    const result = await reportPassage(db, id, networkKey(req), parsed.data.reason);
    if (!result.found) return error(404, "not_found");
    return Response.json({ counted: result.counted, hidden: result.hidden }, { headers: { "Cache-Control": "no-store" } });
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
