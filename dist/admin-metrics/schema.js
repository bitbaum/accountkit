/**
 * bitbaum.admin-metrics/v1: what every product's GET /api/admin/metrics says.
 *
 * Unknown is `null`, never 0. A number is only 0 when something was measured
 * and the answer was nothing. A whole block is `null` when its source is
 * absent in this product (no payments, no AI meter).
 */
export const ADMIN_METRICS_SCHEMA = "bitbaum.admin-metrics/v1";
/** Money to 2 decimals, or null when unknown. */
export function chf(x) {
    if (typeof x !== "number" || !Number.isFinite(x))
        return null;
    const v = Math.round((Math.abs(x) + Number.EPSILON) * 100) / 100;
    return x < 0 && v !== 0 ? -v : v;
}
/** n / d to 4 decimals; null when either is unknown or d is 0 or negative. */
export function rate(n, d) {
    if (typeof n !== "number" || typeof d !== "number")
        return null;
    if (!Number.isFinite(n) || !Number.isFinite(d) || d <= 0)
        return null;
    const v = Math.round((n / d + Number.EPSILON) * 10_000) / 10_000;
    return v;
}
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOP = [
    "schema",
    "app",
    "generated_at",
    "currency",
    "period",
    "users",
    "revenue",
    "ai_cost",
    "reliability",
    "budget",
];
const isObj = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function get(d, path) {
    let cur = d;
    for (const k of path.split(".")) {
        if (!isObj(cur))
            return undefined;
        cur = cur[k];
    }
    return cur;
}
/** Returns the problems found; an empty list means the document is valid. */
export function validate(data, opts = {}) {
    const errs = [];
    if (!isObj(data))
        return ["not an object"];
    const d = data;
    for (const k of Object.keys(d)) {
        // `_example` and `_note` style markers on fixtures are allowed.
        if (!TOP.includes(k) && !k.startsWith("_")) {
            errs.push(`unexpected field ${k}`);
        }
    }
    if (d.schema !== ADMIN_METRICS_SCHEMA)
        errs.push("schema");
    if (typeof d.app !== "string" || !d.app)
        errs.push("app");
    if (typeof d.generated_at !== "string" ||
        Number.isNaN(Date.parse(d.generated_at)))
        errs.push("generated_at");
    if (d.currency !== "CHF")
        errs.push("currency must be CHF");
    const p = d.period;
    if (!isObj(p) ||
        typeof p.from !== "string" ||
        typeof p.to !== "string" ||
        !DATE.test(p.from) ||
        !DATE.test(p.to))
        errs.push("period");
    const num = (path, kind) => {
        const v = get(d, path);
        if (v === null)
            return;
        if (typeof v !== "number" || !Number.isFinite(v)) {
            errs.push(`${path}: number or null`);
            return;
        }
        if (kind === "int" && (!Number.isInteger(v) || v < 0))
            errs.push(`${path}: non-negative integer`);
        if (kind === "chf" && Math.abs(chf(v) - v) > 1e-9)
            errs.push(`${path}: CHF to 2 decimals`);
        if (kind === "rate" && (v < 0 || Math.abs(rate(v, 1) - v) > 1e-9))
            errs.push(`${path}: rate to 4 decimals`);
        if ((kind === "pct" || kind === "any") && v < 0)
            errs.push(`${path}: not negative`);
    };
    const bool = (path) => {
        const v = get(d, path);
        if (v !== null && typeof v !== "boolean")
            errs.push(`${path}: boolean`);
    };
    const block = (name) => {
        const b = d[name];
        if (b === undefined) {
            errs.push(`missing ${name}`);
            return false;
        }
        if (b === null)
            return false;
        if (!isObj(b)) {
            errs.push(`${name}: object or null`);
            return false;
        }
        return true;
    };
    if (block("users")) {
        for (const k of ["active_1d", "active_7d", "active_30d", "signups"])
            num(`users.${k}`, "int");
        num("users.signup_to_paid_rate", "rate");
    }
    if (block("revenue")) {
        const c = get(d, "revenue.customers_by_plan");
        if (c !== null) {
            if (!isObj(c))
                errs.push("revenue.customers_by_plan: object or null");
            else
                for (const [plan, n] of Object.entries(c))
                    if (!Number.isInteger(n) || n < 0)
                        errs.push(`revenue.customers_by_plan.${plan}: integer`);
        }
        for (const k of ["mrr_gross", "mrr_net", "stripe_fees", "refunds"])
            num(`revenue.${k}`, "chf");
        num("revenue.churned_customers", "int");
        num("revenue.churn_rate", "rate");
    }
    if (block("ai_cost")) {
        num("ai_cost.total", "chf");
        const bp = get(d, "ai_cost.by_plan");
        if (bp !== null) {
            if (!isObj(bp))
                errs.push("ai_cost.by_plan: object or null");
            else
                for (const plan of Object.keys(bp)) {
                    num(`ai_cost.by_plan.${plan}.cost`, "chf");
                    num(`ai_cost.by_plan.${plan}.users`, "int");
                    num(`ai_cost.by_plan.${plan}.pct_of_price`, "pct");
                    bool(`ai_cost.by_plan.${plan}.over_cap`);
                }
        }
        const oa = get(d, "ai_cost.over_allowance");
        if (oa !== null) {
            if (!Array.isArray(oa))
                errs.push("ai_cost.over_allowance: array or null");
            else
                oa.forEach((row, i) => {
                    if (!isObj(row) || typeof row.user_ref !== "string")
                        errs.push(`ai_cost.over_allowance.${i}: user_ref`);
                    else {
                        if (typeof row.plan !== "string")
                            errs.push(`ai_cost.over_allowance.${i}.plan`);
                        if (row.cost !== null && typeof row.cost !== "number")
                            errs.push(`ai_cost.over_allowance.${i}.cost`);
                        else if (typeof row.cost === "number" && chf(row.cost) !== row.cost)
                            errs.push(`ai_cost.over_allowance.${i}.cost: CHF to 2 decimals`);
                        if (row.pct_of_allowance !== null &&
                            typeof row.pct_of_allowance !== "number")
                            errs.push(`ai_cost.over_allowance.${i}.pct_of_allowance`);
                        if (row.downgraded !== null && typeof row.downgraded !== "boolean")
                            errs.push(`ai_cost.over_allowance.${i}.downgraded`);
                    }
                });
        }
    }
    if (block("reliability")) {
        const bp = get(d, "reliability.by_provider");
        if (bp !== null) {
            if (!isObj(bp))
                errs.push("reliability.by_provider: object or null");
            else
                for (const prov of Object.keys(bp))
                    for (const k of [
                        "calls",
                        "failures",
                        "rate_limited",
                        "fallback_used",
                    ])
                        num(`reliability.by_provider.${prov}.${k}`, "int");
        }
    }
    if (block("budget")) {
        const rule = get(d, "budget.rule");
        if (rule !== null && typeof rule !== "string")
            errs.push("budget.rule");
        num("budget.limit", "chf");
        num("budget.spent_30d", "chf");
        const or = get(d, "budget.openrouter");
        if (or !== null) {
            if (!isObj(or))
                errs.push("budget.openrouter: object or null");
            else {
                num("budget.openrouter.balance", "chf");
                num("budget.openrouter.limit", "chf");
            }
        }
    }
    for (const path of opts.unknown ?? []) {
        const v = get(d, path);
        if (v !== null && v !== undefined)
            errs.push(`${path}: marked unknown, must be null (got ${String(v)})`);
    }
    return errs;
}
//# sourceMappingURL=schema.js.map