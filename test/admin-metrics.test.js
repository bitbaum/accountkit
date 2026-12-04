import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import {
  createAdminMetricsRoute,
  validate,
  chf,
  rate,
  userRef,
  refKey,
  usdChf,
  fxHeader,
  memoryFxStore,
  AdminMetricsPanel,
} from "../dist/admin-metrics/index.js";

const TOKEN = "t".repeat(40);
const fixture = JSON.parse(
  readFileSync(
    new URL("./fixtures/example-heidi-admin-metrics.json", import.meta.url),
    "utf8",
  ),
);
const NOW = new Date("2026-12-04T12:00:00Z");
const fx = async () => ({ rate: 0.8, date: "2026-12-04", source: "ecb" });

function route(over = {}, env = { ADMIN_METRICS_TOKEN: TOKEN }) {
  return createAdminMetricsRoute({
    app: "demo",
    env,
    now: () => NOW,
    fx,
    sources: {
      users: async () => ({
        active_1d: 1,
        active_7d: 2,
        active_30d: 3,
        signups: 0,
        signup_to_paid_rate: null,
      }),
      revenue: async () => ({
        customers_by_plan: { pro: 2 },
        mrr_gross: chf(19.999),
        mrr_net: null,
        stripe_fees: null,
        refunds: null,
        churned_customers: null,
        churn_rate: null,
      }),
      ...over,
    },
  });
}
const get = (
  h,
  qs = "",
  headers = { authorization: `Bearer ${TOKEN}` },
  method = "GET",
) =>
  h(new Request(`https://x.test/api/admin/metrics${qs}`, { method, headers }));

test("the CFO fixture validates", () => {
  assert.deepEqual(validate(fixture), []);
});

test("validate rejects a wrong shape and a 0 where unknown is marked", () => {
  assert.ok(validate({ ...fixture, schema: "x" }).includes("schema"));
  assert.ok(validate({ ...fixture, currency: "USD" }).length > 0);
  const zero = structuredClone(fixture);
  zero.revenue.stripe_fees = 0;
  assert.deepEqual(validate(zero), []); // a real 0 is allowed...
  assert.ok(validate(zero, { unknown: ["revenue.stripe_fees"] }).length > 0); // ...unless marked unknown
  const nul = structuredClone(fixture);
  nul.revenue.stripe_fees = null;
  assert.deepEqual(validate(nul, { unknown: ["revenue.stripe_fees"] }), []);
  const money = structuredClone(fixture);
  money.revenue.mrr_gross = 1.234;
  assert.ok(validate(money).some((e) => e.includes("2 decimals")));
});

test("rounding: chf is 2dp, rate is 4dp, unknown stays null", () => {
  assert.equal(chf(1.005), 1.01);
  assert.equal(chf(2.345678), 2.35);
  assert.equal(chf(null), null);
  assert.equal(chf(undefined), null);
  assert.equal(chf(NaN), null);
  assert.equal(rate(1, 3), 0.3333);
  assert.equal(rate(2, 3), 0.6667);
  assert.equal(rate(1, 0), null);
  assert.equal(rate(1, null), null);
  assert.equal(rate(null, 5), null);
  assert.equal(rate(0, 5), 0);
});

test("404 when the token is unset or short", async () => {
  for (const env of [
    {},
    { ADMIN_METRICS_TOKEN: "short" },
    { ADMIN_METRICS_TOKEN: "x".repeat(31) },
  ]) {
    const res = await get(route({}, env), "", {
      authorization: "Bearer short",
    });
    assert.equal(res.status, 404);
  }
});

test("401 on a wrong or missing token, with a fixed body", async () => {
  const a = await get(route(), "", {
    authorization: `Bearer ${"w".repeat(40)}`,
  });
  const b = await get(route(), "", {});
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(await a.text(), await b.text());
});

test("200 and schema-valid, no-store, FX header", async () => {
  const res = await get(route());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal(
    res.headers.get("x-fx-usd-chf"),
    "0.8; date=2026-12-04; source=ecb",
  );
  const body = await res.json();
  assert.deepEqual(validate(body), []);
  assert.equal(body.revenue.mrr_gross, 20);
  assert.deepEqual(body.period, { from: "2026-11-04", to: "2026-12-04" });
  assert.equal(body.currency, "CHF");
  assert.ok(!("fx" in body) && !("usd_chf" in body));
});

test("nulls, not zeros: an absent or throwing source gives a null block", async () => {
  const spy = [];
  const orig = console.error;
  console.error = (...a) => spy.push(a.join(" "));
  try {
    const res = await get(
      route({
        users: async () => {
          throw new Error("postgres://user:secret@db/x");
        },
        revenue: undefined,
      }),
    );
    const body = await res.json();
    assert.equal(body.users, null);
    assert.equal(body.revenue, null);
    assert.equal(body.ai_cost, null);
    assert.equal(body.reliability, null);
    assert.equal(body.budget, null);
  } finally {
    console.error = orig;
  }
  assert.deepEqual(spy, ['admin-metrics: source "users" failed']);
});

test("a malformed block is nulled, not shipped", async () => {
  const orig = console.error;
  console.error = () => {};
  try {
    const res = await get(
      route({ revenue: async () => ({ mrr_gross: 1.234 }) }),
    );
    assert.equal((await res.json()).revenue, null);
  } finally {
    console.error = orig;
  }
});

test("bad dates are 400", async () => {
  const h = route();
  for (const qs of [
    "?from=2026-13-01",
    "?from=2026-02-30",
    "?from=yesterday&to=2026-12-01",
    "?from=2026-12-04&to=2026-12-01",
    "?from=2024-01-01&to=2026-12-01",
    "?to=2026-12-04&from=",
  ])
    assert.equal((await get(h, qs)).status, 400, qs);
  assert.equal((await get(h, "?from=2025-12-03&to=2026-12-04")).status, 200); // 366 days
  assert.equal((await get(h, "?from=2025-12-02&to=2026-12-04")).status, 400); // 367 days
  const one = await (await get(h, "?from=2026-12-04&to=2026-12-04")).json();
  assert.deepEqual(one.period, { from: "2026-12-04", to: "2026-12-04" });
});

test("non-GET is 405", async () => {
  for (const m of ["POST", "PUT", "DELETE", "PATCH"]) {
    const res = await get(route(), "", { authorization: `Bearer ${TOKEN}` }, m);
    assert.equal(res.status, 405);
    assert.equal(res.headers.get("allow"), "GET");
  }
});

test("an admin session is accepted instead of the token", async () => {
  const h = (role, env) =>
    createAdminMetricsRoute({
      app: "d",
      env,
      now: () => NOW,
      fx,
      sources: {},
      getSessionRole: async () => role,
    });
  assert.equal((await get(h("admin", {}), "", {})).status, 200);
  assert.equal((await get(h("customer", {}), "", {})).status, 404);
  assert.equal(
    (await get(h("customer", { ADMIN_METRICS_TOKEN: TOKEN }), "", {})).status,
    401,
  );
});

test("the token never appears in any console output or response", async () => {
  const out = [];
  const methods = ["log", "info", "warn", "error", "debug"];
  const saved = methods.map((m) => console[m]);
  methods.forEach(
    (m) => (console[m] = (...a) => out.push(a.map(String).join(" "))),
  );
  const bodies = [];
  try {
    const h = route({
      users: async () => {
        throw new Error(`boom ${TOKEN}`);
      },
    });
    for (const headers of [
      { authorization: `Bearer ${TOKEN}` },
      { authorization: `Bearer ${TOKEN}x` },
      {},
    ])
      bodies.push(await (await get(h, "", headers)).text());
    bodies.push(
      await (
        await get(h, "?from=bad", { authorization: `Bearer ${TOKEN}` })
      ).text(),
    );
    bodies.push(
      await (
        await get(h, "", { authorization: `Bearer ${TOKEN}` }, "POST")
      ).text(),
    );
    bodies.push(
      await (
        await get(route({}, {}), "", { authorization: `Bearer ${TOKEN}` })
      ).text(),
    );
  } finally {
    methods.forEach((m, i) => (console[m] = saved[i]));
  }
  for (const s of [...out, ...bodies])
    assert.ok(!s.includes(TOKEN), "token leaked");
});

test("userRef is stable, differs by key and by id, and has the right shape", () => {
  const a = userRef("user-1", "key-a");
  assert.equal(a, userRef("user-1", "key-a"));
  assert.notEqual(a, userRef("user-1", "key-b"));
  assert.notEqual(a, userRef("user-2", "key-a"));
  assert.match(a, /^u_[A-Za-z0-9_-]{16}$/);
  assert.ok(!a.includes("user-1"));
});

test("refKey: salt wins, else HKDF of the auth secret, else it throws", () => {
  const salted = refKey({ ADMIN_REF_SALT: "salt", BETTER_AUTH_SECRET: "s" });
  assert.deepEqual(salted, new TextEncoder().encode("salt"));
  const d1 = refKey({ BETTER_AUTH_SECRET: "secret-1" });
  assert.deepEqual(d1, refKey({ BETTER_AUTH_SECRET: "secret-1" }));
  assert.notDeepEqual(d1, refKey({ BETTER_AUTH_SECRET: "secret-2" }));
  assert.equal(d1.length, 32);
  assert.notEqual(userRef("u", d1), userRef("u", salted));
  assert.throws(() => refKey({}), /ADMIN_REF_SALT/);
  assert.throws(() => refKey({ ADMIN_REF_SALT: "", BETTER_AUTH_SECRET: "" }));
});

const frank = (rates, date = "2026-12-04") => ({
  ok: true,
  json: async () => ({ base: "EUR", date, rates }),
});

test("fx: USD/CHF is EUR/CHF divided by EUR/USD", async () => {
  const r = await usdChf({
    fetch: async () => frank({ CHF: 0.93, USD: 1.16 }),
    store: memoryFxStore(),
    now: () => NOW,
  });
  assert.deepEqual(r, { rate: 0.8017, date: "2026-12-04", source: "ecb" });
  assert.equal(fxHeader(r), "0.8017; date=2026-12-04; source=ecb");
});

test("fx: at most one fetch per UTC day", async () => {
  let calls = 0;
  const store = memoryFxStore();
  const f = async () => (calls++, frank({ CHF: 0.93, USD: 1.16 }));
  let now = new Date("2026-12-04T00:00:01Z");
  await usdChf({ fetch: f, store, now: () => now });
  now = new Date("2026-12-04T23:59:59Z");
  await usdChf({ fetch: f, store, now: () => now });
  assert.equal(calls, 1);
  now = new Date("2026-12-05T00:00:00Z");
  await usdChf({ fetch: f, store, now: () => now });
  assert.equal(calls, 2);
});

test("fx: any failure or silly rate gives the planning rate, once a day", async () => {
  const cases = [
    async () => {
      throw new Error("offline");
    },
    async () => ({ ok: false, json: async () => ({}) }),
    async () => ({ ok: true, json: async () => ({ nonsense: 1 }) }),
    async () => frank({ CHF: 0.93, USD: 0 }),
    async () => frank({ CHF: 0.2, USD: 1.16 }), // 0.17, below 0.5
    async () => frank({ CHF: 3, USD: 1.16 }), // 2.59, above 1.5
  ];
  for (const f of cases) {
    let calls = 0;
    const store = memoryFxStore();
    const fetch = async (u) => (calls++, f(u));
    const r = await usdChf({ fetch, store, now: () => NOW });
    assert.deepEqual(r, { rate: 0.85, date: "2026-12-04", source: "planning" });
    await usdChf({ fetch, store, now: () => NOW });
    assert.equal(calls, 1);
  }
  const custom = await usdChf({
    fetch: async () => {
      throw new Error("x");
    },
    store: memoryFxStore(),
    now: () => NOW,
    planning: 0.9,
  });
  assert.equal(custom.rate, 0.9);
});

test("the panel shows null as not measured, red when over cap, and the FX line", () => {
  const data = structuredClone(fixture);
  data.revenue.churn_rate = null;
  data.ai_cost.by_plan.heidi_30.over_cap = true;
  data.budget = null;
  const html = renderToStaticMarkup(
    createElement(AdminMetricsPanel, {
      data,
      fx: { rate: 0.8017, date: "2026-12-04", source: "ecb" },
    }),
  );
  assert.match(html, /USD\/CHF 0\.8017 on 2026-12-04 \(ecb\)/);
  assert.match(html, /Churn rate<\/dt><dd[^>]*>not measured yet/);
  assert.match(
    html,
    /Budget: not measured yet|Budget<\/h2><p>Budget: not measured yet/,
  );
  assert.match(
    html,
    /<tr style="[^"]*color:#b00020[^"]*"><th scope="row">heidi_30/,
  );
  assert.match(html, /CHF 24\.58/);
  assert.ok(!/<tr style="[^"]*#b00020[^"]*"><th scope="row">free/.test(html));
});
