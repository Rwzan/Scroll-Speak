import { createQuotaHandler } from "@/lib/api/passages";

/** GET /api/passages/quota: { remaining, limit, resetAt } for this browser today. */
export const GET = createQuotaHandler();
