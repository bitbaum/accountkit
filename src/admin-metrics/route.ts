import { createHash, timingSafeEqual } from "node:crypto";
import { fxHeader, usdChf, type FxRate } from "./fx.js";
import {
  ADMIN_METRICS_SCHEMA,
  validate,
  type AdminMetricsV1,
  type AiCostBlock,
  type BudgetBlock,
  type ReliabilityBlock,
  type RevenueBlock,
  type UsersBlock,
} from "./schema.js";
import type { PeriodContext } from "./users.js";

export interface AdminMetricsContext extends PeriodContext {
  app: string;
}

export interface AiSourceResult {
  ai_cost: AiCostBlock | null;
  reliability: ReliabilityBlock | null;
}

export interface AdminMetricsSources {
  users?: (ctx: AdminMetricsContext) => Promise<UsersBlock | null>;
  revenue?: (ctx: AdminMetricsContext) => Promise<RevenueBlock | null>;
  ai?: (ctx: AdminMetricsContext) => Promise<AiSourceResult | null>;
  budget?: (ctx: AdminMetricsContext) => Promise<BudgetBlock | null>;
}

export interface AdminMetricsRouteOptions {
  app: string;
  sources: AdminMetricsSources;
  /** Defaults to process.env. Only ADMIN_METRICS_TOKEN is read. */
  env?: Record<string, string | undefined>;
  /**
   * An alternative to the bearer token: resolves the signed-in role for a
   * request (accountkit session). "admin" is accepted.
   */
  getSessionRole?: (req: Request) => Promise<string | null | undefined>;
  /**
   * The USD→CHF rate shown in X-FX-Usd-Chf. Default: the ECB daily rate with
   * the planning fallback. `false` leaves the header out.
   */
  fx?: false | (() => Promise<FxRate>);
  now?: () => Date;
}

const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const sha = (s: string) => createHash("sha256").update(s).digest();

function parseDay(s: string): number | null {
  if (!DATE.test(s)) return null;
  const t = Date.parse(`${s}T00:00:00Z`);
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString().slice(0, 10) === s ? t : null;
}

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

function json(body: unknown, status: number, extra: HeadersInit = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });
}

/**
 * GET /api/admin/metrics for a product, as a Web-standard handler (a Next
 * route's `export const GET`).
 *
 * The token is never echoed, logged or put in an error. Unset or short token
 * and no admin session: 404, so the route cannot be probed for.
 */
export function createAdminMetricsRoute(opts: AdminMetricsRouteOptions) {
  const now = opts.now ?? (() => new Date());

  return async function handler(req: Request): Promise<Response> {
    const token = (opts.env ?? process.env).ADMIN_METRICS_TOKEN;
    const tokenOk = typeof token === "string" && token.length >= 32;

    let authed = false;
    if (opts.getSessionRole) {
      try {
        authed = (await opts.getSessionRole(req)) === "admin";
      } catch {
        authed = false;
      }
    }
    if (!authed) {
      if (!tokenOk) return json({ error: "not found" }, 404);
      const header = req.headers.get("authorization") ?? "";
      const m = /^Bearer (.+)$/i.exec(header);
      const given = m ? m[1]! : "";
      // Digests are equal length, so the compare is constant time.
      if (!timingSafeEqual(sha(given), sha(token)) || !m)
        return json({ error: "unauthorized" }, 401, {
          "www-authenticate": "Bearer",
        });
    }

    if (req.method !== "GET")
      return json({ error: "method not allowed" }, 405, { allow: "GET" });

    const url = new URL(req.url);
    const today = parseDay(now().toISOString().slice(0, 10))!;
    const qFrom = url.searchParams.get("from");
    const qTo = url.searchParams.get("to");
    const to = qTo === null ? today : parseDay(qTo);
    const from =
      qFrom === null ? (to === null ? null : to - 30 * DAY) : parseDay(qFrom);
    if (from === null || to === null)
      return json({ error: "from and to must be YYYY-MM-DD" }, 400);
    if (to < from) return json({ error: "to must not be before from" }, 400);
    if ((to - from) / DAY > 366)
      return json({ error: "the period may span at most 366 days" }, 400);

    const ctx: AdminMetricsContext = {
      app: opts.app,
      from: iso(from),
      to: iso(to),
      since: new Date(from),
      until: new Date(to + DAY),
      now: now(),
    };

    const run = async <T>(
      name: string,
      fn?: (c: AdminMetricsContext) => Promise<T>,
    ) => {
      if (!fn) return null;
      try {
        return await fn(ctx);
      } catch {
        // Name only: an error message may carry connection strings or rows.
        console.error(`admin-metrics: source "${name}" failed`);
        return null;
      }
    };
    const fxP = (async () => {
      if (opts.fx === false) return null;
      try {
        return await (
          opts.fx ??
          (() =>
            usdChf({
              now,
              fetch: (u) => fetch(u, { signal: AbortSignal.timeout(3000) }),
            }))
        )();
      } catch {
        return null;
      }
    })();
    const [users, revenue, ai, budget, fx] = await Promise.all([
      run("users", opts.sources.users),
      run("revenue", opts.sources.revenue),
      run("ai", opts.sources.ai),
      run("budget", opts.sources.budget),
      fxP,
    ]);

    const doc: AdminMetricsV1 = {
      schema: ADMIN_METRICS_SCHEMA,
      app: opts.app,
      generated_at: ctx.now.toISOString(),
      currency: "CHF",
      period: { from: ctx.from, to: ctx.to },
      users: users ?? null,
      revenue: revenue ?? null,
      ai_cost: ai?.ai_cost ?? null,
      reliability: ai?.reliability ?? null,
      budget: budget ?? null,
    };
    // A source that returns a malformed block loses that block, not the export.
    const bad = new Set(validate(doc).map((e) => e.split(/[.:]/)[0]!));
    for (const b of bad) {
      if (b in doc && b !== "schema" && b !== "app") {
        console.error(`admin-metrics: block "${b}" failed validation`);
        (doc as unknown as Record<string, unknown>)[b] = null;
      }
    }
    return json(doc, 200, fx ? { "x-fx-usd-chf": fxHeader(fx) } : {});
  };
}
