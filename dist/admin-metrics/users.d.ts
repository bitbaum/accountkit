import type { AnyPgColumn, AnyPgTable } from "drizzle-orm/pg-core";
import type { UsersBlock } from "./schema.js";
export interface AccountUsersTables {
    users: AnyPgTable & {
        id: AnyPgColumn;
        createdAt: AnyPgColumn;
    };
    sessions: AnyPgTable & {
        userId: AnyPgColumn;
        updatedAt: AnyPgColumn;
    };
}
export interface AccountUsersOptions {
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
/**
 * Aggregates over the accountkit users and sessions tables. No rows and no ids
 * leave this function.
 *
 * active_N counts distinct users with a session touched in the last N days.
 * better-auth refreshes updated_at at most once per `updateAge`, so these are
 * a floor, closest for the 7 and 30 day windows.
 */
export declare function accountUsersSource(opts: AccountUsersOptions): (ctx: PeriodContext) => Promise<UsersBlock>;
//# sourceMappingURL=users.d.ts.map