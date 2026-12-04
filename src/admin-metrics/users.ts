import { and, gte, lt, sql } from "drizzle-orm";
import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";
import { rate } from "./schema.js";
import type { UsersBlock } from "./schema.js";

export interface AccountUsersTables {
  users: AnyPgTable & { id: AnyPgColumn; createdAt: AnyPgColumn };
  sessions: AnyPgTable & { userId: AnyPgColumn; updatedAt: AnyPgColumn };
}

export interface AccountUsersOptions {
  // Any drizzle pg database: only select().from().where() is used.
  db: {
    select: (...a: never[]) => unknown;
  };
  /** The product's accountkit tables (createAuthTables(prefix)). */
  tables: AccountUsersTables;
  /**
   * Whether this person has a paid plan. Called per signup in the period and
   * never returned: only the rate leaves. Omit it and signup_to_paid_rate is
   * null (unknown).
   */
  isPaid?: (userId: string) => boolean | Promise<boolean>;
}

export interface PeriodContext {
  from: string;
  to: string;
  /** Start of `from` (UTC). */
  since: Date;
  /** The instant after the end of `to` (UTC). */
  until: Date;
  now: Date;
}

type Q = {
  from(t: unknown): {
    where(c: unknown): Promise<Array<Record<string, unknown>>>;
  };
};

const DAY = 86_400_000;

/**
 * Aggregates over the accountkit users and sessions tables. No rows and no ids
 * leave this function.
 *
 * active_N counts distinct users with a session touched in the last N days.
 * better-auth refreshes updated_at at most once per `updateAge`, so these are
 * a floor, closest for the 7 and 30 day windows.
 */
export function accountUsersSource(opts: AccountUsersOptions) {
  const { tables, isPaid } = opts;
  const select = (shape: unknown) =>
    (opts.db.select as unknown as (s: unknown) => Q)(shape);

  return async (ctx: PeriodContext): Promise<UsersBlock> => {
    const active = async (days: number) => {
      const rows = await select({
        n: sql<number>`count(distinct ${tables.sessions.userId})`,
      })
        .from(tables.sessions)
        .where(
          gte(
            tables.sessions.updatedAt,
            new Date(ctx.now.getTime() - days * DAY),
          ),
        );
      return Number(rows[0]?.n ?? 0);
    };
    const [a1, a7, a30] = await Promise.all([active(1), active(7), active(30)]);

    const signedUp = await select({ id: tables.users.id })
      .from(tables.users)
      .where(
        and(
          gte(tables.users.createdAt, ctx.since),
          lt(tables.users.createdAt, ctx.until),
        ),
      );
    const signups = signedUp.length;

    let paid: number | null = null;
    if (isPaid) {
      paid = 0;
      for (const r of signedUp) if (await isPaid(String(r.id))) paid++;
    }
    return {
      active_1d: a1,
      active_7d: a7,
      active_30d: a30,
      signups,
      signup_to_paid_rate: rate(paid, signups),
    };
  };
}
