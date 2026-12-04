import { and, gte, lt, sql } from "drizzle-orm";
import { rate } from "./schema.js";
const DAY = 86_400_000;
/**
 * Aggregates over the accountkit users and sessions tables. No rows and no ids
 * leave this function.
 *
 * active_N counts distinct users with a session touched in the last N days.
 * better-auth refreshes updated_at at most once per `updateAge`, so these are
 * a floor, closest for the 7 and 30 day windows.
 */
export function accountUsersSource(opts) {
    const { tables, isPaid } = opts;
    const select = (shape) => opts.db.select(shape);
    return async (ctx) => {
        const active = async (days) => {
            const rows = await select({
                n: sql `count(distinct ${tables.sessions.userId})`,
            })
                .from(tables.sessions)
                .where(gte(tables.sessions.updatedAt, new Date(ctx.now.getTime() - days * DAY)));
            return Number(rows[0]?.n ?? 0);
        };
        const [a1, a7, a30] = await Promise.all([active(1), active(7), active(30)]);
        const signedUp = await select({ id: tables.users.id })
            .from(tables.users)
            .where(and(gte(tables.users.createdAt, ctx.since), lt(tables.users.createdAt, ctx.until)));
        const signups = signedUp.length;
        let paid = null;
        if (isPaid) {
            paid = 0;
            for (const r of signedUp)
                if (await isPaid(String(r.id)))
                    paid++;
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
//# sourceMappingURL=users.js.map