import "server-only";
import { createHash } from "node:crypto";
import { Redis } from "@upstash/redis";

/**
 * The daily generation limit (ARCHITECTURE.md §2.6): 10 passages per browser
 * per day, with a per-IP backstop of 30 for visitors who clear cookies.
 * Every applicable key is incremented before calling the model and decremented
 * again if generation fails, so only delivered passages count. Phase 7 adds
 * the account key (§4.4) to the same list.
 */

export const VISITOR_COOKIE = "ss_vid";
const KEY_TTL_SECONDS = 48 * 60 * 60;
const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ── Counter storage ──────────────────────────────────────────────────────────

export interface CounterStore {
  /** Adds one and returns the new value. A new key expires after ttlSeconds. */
  incr(key: string, ttlSeconds: number): Promise<number>;
  decr(key: string): Promise<number>;
  get(key: string): Promise<number>;
}

/** For development and tests. Serverless instances don't share memory, so production uses Upstash. */
export class MemoryStore implements CounterStore {
  private counts = new Map<string, { value: number; expiresAt: number }>();
  constructor(private now: () => number = Date.now) {}

  private live(key: string) {
    const entry = this.counts.get(key);
    if (entry && entry.expiresAt <= this.now()) {
      this.counts.delete(key);
      return undefined;
    }
    return entry;
  }
  async incr(key: string, ttlSeconds: number) {
    const entry = this.live(key) ?? { value: 0, expiresAt: this.now() + ttlSeconds * 1000 };
    entry.value += 1;
    this.counts.set(key, entry);
    return entry.value;
  }
  async decr(key: string) {
    const entry = this.live(key);
    if (!entry) return 0;
    entry.value = Math.max(0, entry.value - 1);
    return entry.value;
  }
  async get(key: string) {
    return this.live(key)?.value ?? 0;
  }
}

export class UpstashStore implements CounterStore {
  constructor(private redis: Redis) {}
  async incr(key: string, ttlSeconds: number) {
    const [value] = await this.redis.multi().incr(key).expire(key, ttlSeconds, "NX").exec<[number, number]>();
    return value;
  }
  async decr(key: string) {
    return this.redis.decr(key);
  }
  async get(key: string) {
    return Number((await this.redis.get<number>(key)) ?? 0);
  }
}

// ── Days in a fixed timezone ─────────────────────────────────────────────────

/** "2026-12-07": the calendar day in timeZone. */
export function dayIn(timeZone: string, at: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** How far timeZone's wall clock is ahead of UTC at that moment, in ms. */
function offsetAt(timeZone: string, at: Date): number {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    })
      .formatToParts(at)
      .map((p) => [p.type, Number(p.value)]),
  );
  const wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
  return wall - Math.floor(at.getTime() / 1000) * 1000;
}

/** The next midnight in timeZone, when the daily count resets. */
export function nextMidnight(timeZone: string, at: Date): Date {
  const [y, m, d] = dayIn(timeZone, at).split("-").map(Number);
  const wallMidnight = Date.UTC(y, m - 1, d + 1);
  const guess = wallMidnight - offsetAt(timeZone, at);
  return new Date(wallMidnight - offsetAt(timeZone, new Date(guess))); // right across a DST change too
}

// ── Quota ────────────────────────────────────────────────────────────────────

export type QuotaConfig = {
  limit: number;
  ipLimit: number;
  timeZone: string;
  salt: string;
  now: () => Date;
  /** Send the visitor cookie with Secure. Off only for plain-http tests. */
  secureCookie: boolean;
};

export type QuotaState = {
  ok: boolean;
  limit: number;
  remaining: number;
  resetAt: Date;
  /** Set-Cookie value for a visitor seen for the first time. */
  setCookie?: string;
};

export type Reservation = QuotaState & { keys: string[] };

export function createQuota(store: CounterStore, config: QuotaConfig) {
  function identify(req: Request) {
    const fromCookie = readCookie(req.headers.get("cookie"), VISITOR_COOKIE);
    const isNew = !fromCookie || !UUID.test(fromCookie);
    const vid = isNew ? crypto.randomUUID() : fromCookie;
    const now = config.now();
    const day = dayIn(config.timeZone, now);
    const ipHash = createHash("sha256").update(`${config.salt}:${clientIp(req)}`).digest("hex").slice(0, 32);
    return {
      vidKey: `quota:vid:${vid}:${day}`,
      ipKey: `quota:ip:${ipHash}:${day}`,
      resetAt: nextMidnight(config.timeZone, now),
      setCookie: isNew ? visitorCookie(vid, config.secureCookie) : undefined,
    };
  }

  const remaining = (vidCount: number, ipCount: number) =>
    Math.max(0, Math.min(config.limit - vidCount, config.ipLimit - ipCount));

  return {
    /** Counts one generation against every key, or refuses (and counts nothing) when any is used up. */
    async reserve(req: Request): Promise<Reservation> {
      const id = identify(req);
      const keys = [id.vidKey, id.ipKey];
      const [vidCount, ipCount] = await Promise.all(keys.map((k) => store.incr(k, KEY_TTL_SECONDS)));
      const ok = vidCount <= config.limit && ipCount <= config.ipLimit;
      if (!ok) await Promise.all(keys.map((k) => store.decr(k)));
      return {
        ok,
        limit: config.limit,
        remaining: ok ? remaining(vidCount, ipCount) : 0,
        resetAt: id.resetAt,
        setCookie: id.setCookie,
        keys: ok ? keys : [],
      };
    },

    /** Gives back a reservation whose generation failed. Returns the state after the refund. */
    async refund(reservation: Reservation): Promise<QuotaState> {
      const [vidCount, ipCount] = await Promise.all(reservation.keys.map((k) => store.decr(k)));
      return {
        ...reservation,
        remaining: reservation.keys.length ? remaining(vidCount, ipCount) : reservation.remaining,
      };
    },

    /** What is left today, without using any. */
    async peek(req: Request): Promise<QuotaState> {
      const id = identify(req);
      const [vidCount, ipCount] = await Promise.all([store.get(id.vidKey), store.get(id.ipKey)]);
      const left = remaining(vidCount, ipCount);
      return { ok: left > 0, limit: config.limit, remaining: left, resetAt: id.resetAt, setCookie: id.setCookie };
    },
  };
}

export type Quota = ReturnType<typeof createQuota>;

export function quotaHeaders(state: QuotaState): Headers {
  const headers = new Headers({
    "Cache-Control": "no-store",
    "X-Quota-Limit": String(state.limit),
    "X-Quota-Remaining": String(state.remaining),
    "X-Quota-Reset": state.resetAt.toISOString(),
  });
  if (state.setCookie) headers.append("Set-Cookie", state.setCookie);
  return headers;
}

// ── Request helpers ──────────────────────────────────────────────────────────

export function readCookie(header: string | null, name: string): string | undefined {
  for (const part of header?.split(";") ?? []) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return undefined;
}

function visitorCookie(vid: string, secure: boolean): string {
  return [
    `${VISITOR_COOKIE}=${vid}`,
    "Path=/",
    `Max-Age=${ONE_YEAR_SECONDS}`,
    "HttpOnly",
    "SameSite=Lax",
    ...(secure ? ["Secure"] : []),
  ].join("; ");
}

/** The client IP from the proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || req.headers.get("x-real-ip")?.trim() || "unknown";
}

/** A salted hash: the only form in which visitor and network ids are ever stored. */
export function saltedHash(value: string, salt = quotaConfigFromEnv().salt): string {
  return createHash("sha256").update(`${salt}:${value}`).digest("hex").slice(0, 32);
}

/** The requester's network (hashed IP): one report per network per passage. */
export function networkKey(req: Request): string {
  return saltedHash(`ip:${clientIp(req)}`);
}

/** The requester's browser (hashed ss_vid cookie), or null without a valid cookie. */
export function visitorKey(req: Request): string | null {
  const vid = readCookie(req.headers.get("cookie"), VISITOR_COOKIE);
  return vid && UUID.test(vid) ? saltedHash(`vid:${vid}`) : null;
}

// ── The app's instance, configured from the environment ─────────────────────

function positiveInt(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

export function quotaConfigFromEnv(env: NodeJS.ProcessEnv = process.env): QuotaConfig {
  const limit = positiveInt(env.QUOTA_DAILY_LIMIT, 10);
  return {
    limit,
    ipLimit: positiveInt(env.QUOTA_IP_DAILY_LIMIT, 30),
    timeZone: env.QUOTA_TZ || "Asia/Riyadh",
    salt: env.QUOTA_IP_SALT || "scroll-speak-dev-salt",
    now: () => new Date(),
    secureCookie: true,
  };
}

const globalForQuota = globalThis as unknown as { __ssQuota?: Quota };

/** One shared instance (it survives hot reloads in development). */
export function defaultQuota(): Quota {
  if (globalForQuota.__ssQuota) return globalForQuota.__ssQuota;
  // Upstash's own names, or the KV_* names the Vercel Marketplace integration sets.
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (process.env.VERCEL) {
    if (!url || !token) console.warn("[quota] No Redis (UPSTASH_REDIS_REST_* or KV_REST_API_*): counting in memory, per instance.");
    if (!process.env.QUOTA_IP_SALT) console.warn("[quota] QUOTA_IP_SALT not set: IP hashes use the default salt.");
  }
  const store = url && token ? new UpstashStore(new Redis({ url, token })) : new MemoryStore();
  return (globalForQuota.__ssQuota = createQuota(store, quotaConfigFromEnv()));
}
