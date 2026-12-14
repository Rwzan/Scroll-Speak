import { createDataHandlers } from "@/lib/api/me";

const handlers = createDataHandlers();

/** GET: my synced history and words · PUT: merge this browser's copy in (ADR-30). */
export const GET = handlers.GET;
export const PUT = handlers.PUT;
