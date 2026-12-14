import { connection } from "next/server";
import { createLibraryHandler } from "@/lib/api/passages";

const handler = createLibraryHandler();

/** GET /api/library: the shared, reader-generated passages (ADR-28). */
export async function GET() {
  await connection(); // always at request time: the list changes whenever someone generates
  return handler();
}
