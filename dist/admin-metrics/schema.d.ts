/**
 * bitbaum.admin-metrics/v1: what every product's GET /api/admin/metrics says.
 *
 * Unknown is `null`, never 0. A number is only 0 when something was measured
 * and the answer was nothing. A whole block is `null` when its source is
 * absent in this product (no payments, no AI meter).
 */
export declare const ADMIN_METRICS_SCHEMA: "bitbaum.admin-metrics/v1";
export type Num = number | null;
export interface UsersBlock {
    active_1d: Num;
    active_7d: Num;
    active_30d: Num;
    signups: Num;
    signup_to_paid_rate: Num;
}
export interface RevenueBlock {
    customers_by_plan: Record<string, number> | null;
    mrr_gross: Num;
    mrr_net: Num;
    stripe_fees: Num;
    refunds: Num;
    churned_customers: Num;
    churn_rate: Num;
}
export interface PlanCost {
    cost: Num;
    users: Num;
    pct_of_price: Num;
    over_cap: boolean | null;
}
export interface OverAllowance {
    user_ref: string;
    plan: string;
    cost: Num;
    pct_of_allowance: Num;
    downgraded: boolean | null;
}
export interface AiCostBlock {
    total: Num;
    by_plan: Record<string, PlanCost> | null;
    over_allowance: OverAllowance[] | null;
}
export interface ProviderReliability {
    calls: Num;
    failures: Num;
    rate_limited: Num;
    fallback_used: Num;
}
export interface ReliabilityBlock {
    by_provider: Record<string, ProviderReliability> | null;
}
export interface BudgetBlock {
    rule: string | null;
    limit: Num;
    spent_30d: Num;
    openrouter: {
        balance: Num;
        limit: Num;
    } | null;
}
export interface AdminMetricsV1 {
    schema: typeof ADMIN_METRICS_SCHEMA;
    app: string;
    generated_at: string;
    currency: "CHF";
    period: {
        from: string;
        to: string;
    };
    users: UsersBlock | null;
    revenue: RevenueBlock | null;
    ai_cost: AiCostBlock | null;
    reliability: ReliabilityBlock | null;
    budget: BudgetBlock | null;
}
/** Money to 2 decimals, or null when unknown. */
export declare function chf(x: number | null | undefined): number | null;
/** n / d to 4 decimals; null when either is unknown or d is 0 or negative. */
export declare function rate(n: number | null | undefined, d: number | null | undefined): number | null;
export interface ValidateOptions {
    /**
     * Dotted paths the producer knows it could not measure (for example
     * "revenue.stripe_fees"). They must be null: a 0 there is a lie.
     */
    unknown?: readonly string[];
}
/** Returns the problems found; an empty list means the document is valid. */
export declare function validate(data: unknown, opts?: ValidateOptions): string[];
//# sourceMappingURL=schema.d.ts.map