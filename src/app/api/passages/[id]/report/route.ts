import { createReportHandler } from "@/lib/api/passages";

const handler = createReportHandler();

/** POST /api/passages/{id}/report { reason }: report a shared passage (ADR-28). */
export async function POST(req: Request, ctx: RouteContext<"/api/passages/[id]/report">) {
  const { id } = await ctx.params;
  return handler(req, id);
}
