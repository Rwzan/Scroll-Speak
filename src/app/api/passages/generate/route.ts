import { createGenerateHandler } from "@/lib/api/passages";

/** POST /api/passages/generate: one AI passage, counted against the daily quota. ARCHITECTURE.md §2. */
export const maxDuration = 30;

export const POST = createGenerateHandler();
