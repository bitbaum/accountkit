import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { createAuthTables } from "@bitbaum/accountkit/auth/schema";
import { accountUsersSource } from "@bitbaum/accountkit/admin-metrics";

const NOW = new Date("2026-12-04T12:00:00Z");
const ago = (days) => new Date(NOW.getTime() - days * 86_400_000);

test("accountUsersSource returns aggregates only, from the account tables", async () => {
  const tables = createAuthTables("a_");
  const t = { users: tables.user, sessions: tables.session };
  const client = new PGlite();
  const db = drizzle(client);
  const sql = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson(tables),
  );
  for (const stmt of sql.join("\n").split("--> statement-breakpoint"))
    if (stmt.trim()) await client.exec(stmt);

  const user = (id, createdAt) => ({
    id,
    email: `${id}@x.invalid`,
    createdAt,
    updatedAt: createdAt,
  });
  await db.insert(tables.user).values([
    user("a", ago(40)),
    user("b", ago(10)), // signed up in the period
    user("c", ago(5)), // signed up in the period
    user("d", ago(2)), // signed up in the period
  ]);
  const session = (id, userId, touched) => ({
    id,
    userId,
    token: id,
    expiresAt: ago(-30),
    createdAt: touched,
    updatedAt: touched,
  });
  await db.insert(tables.session).values([
    session("s1", "a", ago(0.5)),
    session("s2", "a", ago(0.2)), // same user twice: counted once
    session("s3", "b", ago(3)),
    session("s4", "c", ago(20)),
    session("s5", "d", ago(100)),
  ]);

  const ctx = {
    from: "2026-11-20",
    to: "2026-12-04",
    since: new Date("2026-11-20T00:00:00Z"),
    until: new Date("2026-12-05T00:00:00Z"),
    now: NOW,
  };
  const out = await accountUsersSource({
    db,
    tables: t,
    isPaid: (id) => id === "b",
  })(ctx);
  assert.deepEqual(out, {
    active_1d: 1,
    active_7d: 2,
    active_30d: 3,
    signups: 3,
    signup_to_paid_rate: 0.3333,
  });
  assert.deepEqual(Object.keys(out).sort(), [
    "active_1d",
    "active_30d",
    "active_7d",
    "signup_to_paid_rate",
    "signups",
  ]);

  const noPay = await accountUsersSource({ db, tables: t })(ctx);
  assert.equal(noPay.signup_to_paid_rate, null);
  const none = await accountUsersSource({ db, tables: t, isPaid: () => true })({
    ...ctx,
    since: new Date("2020-01-01T00:00:00Z"),
    until: new Date("2020-01-02T00:00:00Z"),
  });
  assert.equal(none.signups, 0);
  assert.equal(none.signup_to_paid_rate, null);
  await client.close();
});
