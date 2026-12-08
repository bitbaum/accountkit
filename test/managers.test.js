import { test } from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import {
  createAuthTables,
  createManagerTables,
} from "@bitbaum/accountkit/auth/schema";
import {
  createManagers,
  ManagerRefusal,
  managerTableNames,
} from "@bitbaum/accountkit/auth/managers";

async function fixture(prefix = "") {
  const pg = new PGlite();
  const tables = {
    ...createAuthTables(prefix),
    ...createManagerTables(prefix),
  };
  const statements = await generateMigration(
    generateDrizzleJson({}),
    generateDrizzleJson(tables),
  );
  await pg.exec(statements.join("\n"));
  const names = managerTableNames(prefix);
  for (const [id, role] of [
    ["owner", "admin"],
    ["second", "admin"],
    ["member", "customer"],
    ["staff", "staff"],
  ]) {
    await pg.query(
      `insert into "${names.users}" (id, name, email, role) values ($1, $1, $2, $3)`,
      [id, `${id}@example.test`, role],
    );
  }
  const run = (text, params) =>
    pg.query(text, [...params]).then((result) => result.rows);
  return { pg, names, managers: createManagers({ run, tables: names }) };
}

for (const prefix of ["", "auth_"]) {
  test(`published management contract: single-use invitations and live roles (${prefix || "default"} tables)`, async () => {
    const { pg, names, managers } = await fixture(prefix);
    try {
      const owner = { userId: "owner", role: "admin" };
      const token = await managers.invite(owner, "staff");
      const [{ token_hash: stored }] = (
        await pg.query(`select token_hash from "${names.invites}"`)
      ).rows;
      assert.notEqual(stored, token);
      assert.match(stored, /^[0-9a-f]{64}$/);
      assert.equal(await managers.peek(token), "staff");
      assert.equal(
        await managers.accept(token, "missing"),
        null,
        "a nonexistent account cannot burn the link",
      );
      assert.equal(await managers.accept(token, "member"), "staff");
      assert.equal(
        await managers.accept(token, "second"),
        null,
        "one link grants access only once",
      );
      assert.equal(await managers.peek(token), null);
      const next = await managers.invite(owner, "staff");
      assert.equal(
        await managers.remove({ userId: "second", role: "admin" }, "owner"),
        true,
      );
      assert.equal(
        await managers.peek(next),
        null,
        "a removed admin's open links stop working",
      );
      await assert.rejects(
        () => managers.invite(owner, "admin"),
        ManagerRefusal,
        "a stale session cannot grant access",
      );
      assert.equal(
        await managers.remove({ userId: "second", role: "admin" }, "second"),
        false,
      );
      assert.equal(
        (await managers.managers()).filter((m) => m.role === "admin").length,
        1,
      );
      assert.ok(
        (await managers.recentEvents()).some(
          (e) => e.action === "accepted" && e.target === "member",
        ),
      );
    } finally {
      await pg.close();
    }
  });
}

test("staff cannot invite and table identifiers cannot inject SQL", async () => {
  const { pg, managers } = await fixture();
  try {
    await assert.rejects(
      () => managers.invite({ userId: "staff", role: "staff" }, "admin"),
      ManagerRefusal,
    );
    assert.throws(
      () =>
        createManagers({
          run: async () => [],
          tables: { users: 'users"; drop table users;' },
        }),
      TypeError,
    );
  } finally {
    await pg.close();
  }
});
