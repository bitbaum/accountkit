/**
 * A stable, non-reversible pseudonym for a user in an export. Per product (the
 * key is per product), so refs cannot be joined across apps.
 */
export declare function userRef(id: string, key: string | Uint8Array): string;
type Env = Record<string, string | undefined>;
/**
 * The key for userRef: ADMIN_REF_SALT if set, else derived from
 * BETTER_AUTH_SECRET with HKDF-SHA256 ("admin-ref"). Throws when neither is
 * there: there is no constant fallback, because a known key makes the refs
 * reversible by guessing ids.
 */
export declare function refKey(env?: Env): Uint8Array;
export {};
//# sourceMappingURL=ref.d.ts.map