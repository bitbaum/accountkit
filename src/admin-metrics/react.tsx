import type { ReactNode } from "react";
import type { FxRate } from "./fx.js";
import type { AdminMetricsV1 } from "./schema.js";

const NOT_MEASURED = "not measured yet";
const RED = "#b00020";

const money = (v: number | null | undefined) =>
  typeof v === "number" ? `CHF ${v.toFixed(2)}` : NOT_MEASURED;
const count = (v: number | null | undefined) =>
  typeof v === "number" ? String(v) : NOT_MEASURED;
const pct = (v: number | null | undefined, ratio = false) =>
  typeof v === "number" ? `${(ratio ? v * 100 : v).toFixed(1)}%` : NOT_MEASURED;

function Card(props: { title: string; children: ReactNode }) {
  return (
    <section
      className="admin-metrics-card"
      aria-label={props.title}
      style={{
        border: "1px solid #ccc",
        borderRadius: 8,
        padding: 16,
        margin: "0 0 16px",
      }}
    >
      <h2 style={{ fontSize: "1.1rem", margin: "0 0 8px" }}>{props.title}</h2>
      {props.children}
    </section>
  );
}

function Rows(props: { rows: Array<[string, ReactNode]> }) {
  return (
    <dl style={{ margin: 0 }}>
      {props.rows.map(([k, v]) => (
        <div
          key={k}
          style={{ display: "flex", justifyContent: "space-between", gap: 16 }}
        >
          <dt>{k}</dt>
          <dd style={{ margin: 0 }}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Missing(props: { what: string }) {
  return (
    <p>
      {props.what}: {NOT_MEASURED}
    </p>
  );
}

/**
 * The thin per-app /admin page: plain accessible cards and tables over one
 * export. No data fetching here: the page loads it server-side and passes it.
 */
export function AdminMetricsPanel(props: {
  data: AdminMetricsV1;
  fx?: FxRate | null;
}) {
  const { data: d, fx } = props;
  const plans = d.ai_cost?.by_plan ? Object.entries(d.ai_cost.by_plan) : null;
  const providers = d.reliability?.by_provider
    ? Object.entries(d.reliability.by_provider)
    : null;
  return (
    <div className="admin-metrics">
      <h1 style={{ fontSize: "1.4rem" }}>{d.app}: admin metrics</h1>
      <p>
        {d.period.from} to {d.period.to}, generated {d.generated_at}. All money
        in CHF.
        {fx ? ` USD/CHF ${fx.rate} on ${fx.date} (${fx.source})` : ""}
      </p>

      <Card title="Users">
        {d.users ? (
          <Rows
            rows={[
              ["Active, 1 day", count(d.users.active_1d)],
              ["Active, 7 days", count(d.users.active_7d)],
              ["Active, 30 days", count(d.users.active_30d)],
              ["Signups", count(d.users.signups)],
              ["Signup to paid", pct(d.users.signup_to_paid_rate, true)],
            ]}
          />
        ) : (
          <Missing what="Users" />
        )}
      </Card>

      <Card title="Revenue">
        {d.revenue ? (
          <>
            <Rows
              rows={[
                ["MRR gross", money(d.revenue.mrr_gross)],
                ["MRR net", money(d.revenue.mrr_net)],
                ["Stripe fees", money(d.revenue.stripe_fees)],
                ["Refunds", money(d.revenue.refunds)],
                ["Churned customers", count(d.revenue.churned_customers)],
                ["Churn rate", pct(d.revenue.churn_rate, true)],
              ]}
            />
            {d.revenue.customers_by_plan ? (
              <table>
                <caption>Customers by plan</caption>
                <thead>
                  <tr>
                    <th scope="col">Plan</th>
                    <th scope="col">Customers</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(d.revenue.customers_by_plan).map(([p, n]) => (
                    <tr key={p}>
                      <th scope="row">{p}</th>
                      <td>{n}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Missing what="Customers by plan" />
            )}
          </>
        ) : (
          <Missing what="Revenue" />
        )}
      </Card>

      <Card title="AI cost">
        {d.ai_cost ? (
          <>
            <p>Total: {money(d.ai_cost.total)}</p>
            {plans ? (
              <table>
                <caption>By plan</caption>
                <thead>
                  <tr>
                    <th scope="col">Plan</th>
                    <th scope="col">Cost</th>
                    <th scope="col">Users</th>
                    <th scope="col">% of price</th>
                    <th scope="col">Over cap</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.map(([p, v]) => (
                    <tr
                      key={p}
                      style={
                        v.over_cap ? { color: RED, fontWeight: 600 } : undefined
                      }
                    >
                      <th scope="row">{p}</th>
                      <td>{money(v.cost)}</td>
                      <td>{count(v.users)}</td>
                      <td>{pct(v.pct_of_price)}</td>
                      <td>
                        {v.over_cap === null
                          ? NOT_MEASURED
                          : v.over_cap
                            ? "yes"
                            : "no"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Missing what="Cost by plan" />
            )}
            {d.ai_cost.over_allowance === null ? (
              <Missing what="Over allowance" />
            ) : d.ai_cost.over_allowance.length === 0 ? (
              <p>Nobody is over their allowance.</p>
            ) : (
              <table>
                <caption>Over allowance</caption>
                <thead>
                  <tr>
                    <th scope="col">User</th>
                    <th scope="col">Plan</th>
                    <th scope="col">Cost</th>
                    <th scope="col">% of allowance</th>
                    <th scope="col">Downgraded</th>
                  </tr>
                </thead>
                <tbody>
                  {d.ai_cost.over_allowance.map((o) => (
                    <tr key={o.user_ref} style={{ color: RED }}>
                      <th scope="row">{o.user_ref}</th>
                      <td>{o.plan}</td>
                      <td>{money(o.cost)}</td>
                      <td>{pct(o.pct_of_allowance)}</td>
                      <td>
                        {o.downgraded === null
                          ? NOT_MEASURED
                          : o.downgraded
                            ? "yes"
                            : "no"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : (
          <Missing what="AI cost" />
        )}
      </Card>

      <Card title="Reliability">
        {providers ? (
          <table>
            <caption>By provider</caption>
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Calls</th>
                <th scope="col">Failures</th>
                <th scope="col">Rate limited</th>
                <th scope="col">Fallback used</th>
              </tr>
            </thead>
            <tbody>
              {providers.map(([p, v]) => (
                <tr key={p}>
                  <th scope="row">{p}</th>
                  <td>{count(v.calls)}</td>
                  <td>{count(v.failures)}</td>
                  <td>{count(v.rate_limited)}</td>
                  <td>{count(v.fallback_used)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Missing what="Reliability" />
        )}
      </Card>

      <Card title="Budget">
        {d.budget ? (
          <Rows
            rows={[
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
            ]}
          />
        ) : (
          <Missing what="Budget" />
        )}
      </Card>
    </div>
  );
}
