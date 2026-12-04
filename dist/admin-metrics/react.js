import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
const NOT_MEASURED = "not measured yet";
const RED = "#b00020";
const money = (v) => typeof v === "number" ? `CHF ${v.toFixed(2)}` : NOT_MEASURED;
const count = (v) => typeof v === "number" ? String(v) : NOT_MEASURED;
const pct = (v, ratio = false) => typeof v === "number" ? `${(ratio ? v * 100 : v).toFixed(1)}%` : NOT_MEASURED;
function Card(props) {
    return (_jsxs("section", { className: "admin-metrics-card", "aria-label": props.title, style: {
            border: "1px solid #ccc",
            borderRadius: 8,
            padding: 16,
            margin: "0 0 16px",
        }, children: [_jsx("h2", { style: { fontSize: "1.1rem", margin: "0 0 8px" }, children: props.title }), props.children] }));
}
function Rows(props) {
    return (_jsx("dl", { style: { margin: 0 }, children: props.rows.map(([k, v]) => (_jsxs("div", { style: { display: "flex", justifyContent: "space-between", gap: 16 }, children: [_jsx("dt", { children: k }), _jsx("dd", { style: { margin: 0 }, children: v })] }, k))) }));
}
function Missing(props) {
    return (_jsxs("p", { children: [props.what, ": ", NOT_MEASURED] }));
}
/**
 * The thin per-app /admin page: plain accessible cards and tables over one
 * export. No data fetching here: the page loads it server-side and passes it.
 */
export function AdminMetricsPanel(props) {
    const { data: d, fx } = props;
    const plans = d.ai_cost?.by_plan ? Object.entries(d.ai_cost.by_plan) : null;
    const providers = d.reliability?.by_provider
        ? Object.entries(d.reliability.by_provider)
        : null;
    return (_jsxs("div", { className: "admin-metrics", children: [_jsxs("h1", { style: { fontSize: "1.4rem" }, children: [d.app, ": admin metrics"] }), _jsxs("p", { children: [d.period.from, " to ", d.period.to, ", generated ", d.generated_at, ". All money in CHF.", fx ? ` USD/CHF ${fx.rate} on ${fx.date} (${fx.source})` : ""] }), _jsx(Card, { title: "Users", children: d.users ? (_jsx(Rows, { rows: [
                        ["Active, 1 day", count(d.users.active_1d)],
                        ["Active, 7 days", count(d.users.active_7d)],
                        ["Active, 30 days", count(d.users.active_30d)],
                        ["Signups", count(d.users.signups)],
                        ["Signup to paid", pct(d.users.signup_to_paid_rate, true)],
                    ] })) : (_jsx(Missing, { what: "Users" })) }), _jsx(Card, { title: "Revenue", children: d.revenue ? (_jsxs(_Fragment, { children: [_jsx(Rows, { rows: [
                                ["MRR gross", money(d.revenue.mrr_gross)],
                                ["MRR net", money(d.revenue.mrr_net)],
                                ["Stripe fees", money(d.revenue.stripe_fees)],
                                ["Refunds", money(d.revenue.refunds)],
                                ["Churned customers", count(d.revenue.churned_customers)],
                                ["Churn rate", pct(d.revenue.churn_rate, true)],
                            ] }), d.revenue.customers_by_plan ? (_jsxs("table", { children: [_jsx("caption", { children: "Customers by plan" }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Plan" }), _jsx("th", { scope: "col", children: "Customers" })] }) }), _jsx("tbody", { children: Object.entries(d.revenue.customers_by_plan).map(([p, n]) => (_jsxs("tr", { children: [_jsx("th", { scope: "row", children: p }), _jsx("td", { children: n })] }, p))) })] })) : (_jsx(Missing, { what: "Customers by plan" }))] })) : (_jsx(Missing, { what: "Revenue" })) }), _jsx(Card, { title: "AI cost", children: d.ai_cost ? (_jsxs(_Fragment, { children: [_jsxs("p", { children: ["Total: ", money(d.ai_cost.total)] }), plans ? (_jsxs("table", { children: [_jsx("caption", { children: "By plan" }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Plan" }), _jsx("th", { scope: "col", children: "Cost" }), _jsx("th", { scope: "col", children: "Users" }), _jsx("th", { scope: "col", children: "% of price" }), _jsx("th", { scope: "col", children: "Over cap" })] }) }), _jsx("tbody", { children: plans.map(([p, v]) => (_jsxs("tr", { style: v.over_cap ? { color: RED, fontWeight: 600 } : undefined, children: [_jsx("th", { scope: "row", children: p }), _jsx("td", { children: money(v.cost) }), _jsx("td", { children: count(v.users) }), _jsx("td", { children: pct(v.pct_of_price) }), _jsx("td", { children: v.over_cap === null
                                                    ? NOT_MEASURED
                                                    : v.over_cap
                                                        ? "yes"
                                                        : "no" })] }, p))) })] })) : (_jsx(Missing, { what: "Cost by plan" })), d.ai_cost.over_allowance === null ? (_jsx(Missing, { what: "Over allowance" })) : d.ai_cost.over_allowance.length === 0 ? (_jsx("p", { children: "Nobody is over their allowance." })) : (_jsxs("table", { children: [_jsx("caption", { children: "Over allowance" }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "User" }), _jsx("th", { scope: "col", children: "Plan" }), _jsx("th", { scope: "col", children: "Cost" }), _jsx("th", { scope: "col", children: "% of allowance" }), _jsx("th", { scope: "col", children: "Downgraded" })] }) }), _jsx("tbody", { children: d.ai_cost.over_allowance.map((o) => (_jsxs("tr", { style: { color: RED }, children: [_jsx("th", { scope: "row", children: o.user_ref }), _jsx("td", { children: o.plan }), _jsx("td", { children: money(o.cost) }), _jsx("td", { children: pct(o.pct_of_allowance) }), _jsx("td", { children: o.downgraded === null
                                                    ? NOT_MEASURED
                                                    : o.downgraded
                                                        ? "yes"
                                                        : "no" })] }, o.user_ref))) })] }))] })) : (_jsx(Missing, { what: "AI cost" })) }), _jsx(Card, { title: "Reliability", children: providers ? (_jsxs("table", { children: [_jsx("caption", { children: "By provider" }), _jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { scope: "col", children: "Provider" }), _jsx("th", { scope: "col", children: "Calls" }), _jsx("th", { scope: "col", children: "Failures" }), _jsx("th", { scope: "col", children: "Rate limited" }), _jsx("th", { scope: "col", children: "Fallback used" })] }) }), _jsx("tbody", { children: providers.map(([p, v]) => (_jsxs("tr", { children: [_jsx("th", { scope: "row", children: p }), _jsx("td", { children: count(v.calls) }), _jsx("td", { children: count(v.failures) }), _jsx("td", { children: count(v.rate_limited) }), _jsx("td", { children: count(v.fallback_used) })] }, p))) })] })) : (_jsx(Missing, { what: "Reliability" })) }), _jsx(Card, { title: "Budget", children: d.budget ? (_jsx(Rows, { rows: [
                        ["Rule", d.budget.rule ?? NOT_MEASURED],
                        ["Limit", money(d.budget.limit)],
                        ["Spent, 30 days", money(d.budget.spent_30d)],
                        [
                            "OpenRouter balance",
                            d.budget.openrouter
                                ? money(d.budget.openrouter.balance)
                                : NOT_MEASURED,
                        ],
                        [
                            "OpenRouter limit",
                            d.budget.openrouter
                                ? money(d.budget.openrouter.limit)
                                : NOT_MEASURED,
                        ],
                    ] })) : (_jsx(Missing, { what: "Budget" })) })] }));
}
//# sourceMappingURL=react.js.map