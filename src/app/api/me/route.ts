import { createDeleteHandler, createMeHandler } from "@/lib/api/me";

/** GET: { enabled, user } · DELETE: delete my account and its data (ADR-29). */
export const GET = createMeHandler();
export const DELETE = createDeleteHandler();
