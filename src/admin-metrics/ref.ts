import { createHmac, hkdfSync } from "node:crypto";

/**
 * A stable, non-reversible pseudonym for a user in an export. Per product (the
 * key is per product), so refs cannot be joined across apps.
 */
export function userRef(id: string, key: string | Uint8Array): string {
  const mac = createHmac("sha256", key).update(id).digest("base64url");
  return "u_" + mac.slice(0, 16);
}

type Env = Record<string, string | undefined>;

/**
 * The key for userRef: ADMIN_REF_SALT if set, else derived from
 * BETTER_AUTH_SECRET with HKDF-SHA256 ("admin-ref"). Throws when neither is
 * there: there is no constant fallback, because a known key makes the refs
 * reversible by guessing ids.
 */
export function refKey(env: Env = process.env): Uint8Array {
  const salt = env.ADMIN_REF_SALT;
  if (salt) return new TextEncoder().encode(salt);
  const secret = env.BETTER_AUTH_SECRET;
  if (secret)
    return new Uint8Array(
      hkdfSync("sha256", secret, new Uint8Array(0), "admin-ref", 32),
    );
  throw new Error(
    "admin-metrics: set ADMIN_REF_SALT or BETTER_AUTH_SECRET to derive user refs",
  );
}
