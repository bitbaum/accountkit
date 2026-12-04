import { type FxRate } from "./fx.js";
import { type AiCostBlock, type BudgetBlock, type ReliabilityBlock, type RevenueBlock, type UsersBlock } from "./schema.js";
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
/**
 * GET /api/admin/metrics for a product, as a Web-standard handler (a Next
 * route's `export const GET`).
 *
 * The token is never echoed, logged or put in an error. Unset or short token
 * and no admin session: 404, so the route cannot be probed for.
 */
export declare function createAdminMetricsRoute(opts: AdminMetricsRouteOptions): (req: Request) => Promise<Response>;
//# sourceMappingURL=route.d.ts.map