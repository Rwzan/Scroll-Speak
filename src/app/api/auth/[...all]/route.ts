import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/lib/auth";

/** Better Auth's endpoints (sign in with Google, callback, session, sign out). 404 when accounts are off. */
function handlers() {
  const auth = getAuth();
  return auth ? toNextJsHandler(auth) : null;
}

const off = () => Response.json({ error: "accounts_off" }, { status: 404 });

export async function GET(req: Request) {
  return handlers()?.GET(req) ?? off();
}

export async function POST(req: Request) {
  return handlers()?.POST(req) ?? off();
}
