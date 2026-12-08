/**
 * Resource-bound OAuth access tokens, shared by protected application APIs.
 * A successful login is not a spending grant. The host must still resolve the
 * subject through its explicit identity link and check its own active grant,
 * model allowlist and budget for the returned client id on every request.
 */
import {
  createRemoteJWKSet,
  errors,
  jwtVerify,
  type JWTVerifyGetKey,
} from "jose";

export type ResourceAccessToken = {
  subject: string;
  clientId: string;
  scopes: readonly string[];
  expiresAt: number;
};
export type ResourceTokenResult =
  { ok: true; token: ResourceAccessToken } | { ok: false };
export type ResourceTokenOptions = {
  /** Trusted server configuration; never take issuer/audience/keys from a token. */
  issuer: string;
  audience: string;
  keys: JWTVerifyGetKey;
  now?: Date;
};

/**
 * Only RS256 tokens for this resource, with an expiry, subject and OAuth client.
 * Malformed credentials return a generic refusal. Issuer/key-service failures
 * propagate so the host can return 503 rather than asking the user to log in.
 * Claims and tokens are never logged or returned wholesale.
 */
export async function verifyResourceAccessToken(
  jwt: string,
  options: ResourceTokenOptions,
): Promise<ResourceTokenResult> {
  if (!options.issuer || !options.audience) {
    throw new TypeError(
      "resource token verification requires issuer and audience",
    );
  }
  if (!jwt || jwt.length > 16_384) return { ok: false };
  try {
    const { payload } = await jwtVerify(jwt, options.keys, {
      issuer: options.issuer,
      audience: options.audience,
      algorithms: ["RS256"],
      requiredClaims: ["exp", "sub", "client_id"],
      clockTolerance: 60,
      ...(options.now ? { currentDate: options.now } : {}),
    });
    if (
      typeof payload.sub !== "string" ||
      !payload.sub.trim() ||
      typeof payload.client_id !== "string" ||
      !payload.client_id.trim() ||
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      (payload.scope !== undefined && typeof payload.scope !== "string")
    )
      return { ok: false };
    return {
      ok: true,
      token: {
        subject: payload.sub,
        clientId: payload.client_id,
        expiresAt: payload.exp,
        scopes: [
          ...new Set(
            (typeof payload.scope === "string" ? payload.scope : "")
              .split(/\s+/)
              .filter(Boolean),
          ),
        ],
      },
    };
  } catch (error) {
    if (
      error instanceof errors.JWTClaimValidationFailed ||
      error instanceof errors.JWTExpired ||
      error instanceof errors.JWSSignatureVerificationFailed ||
      error instanceof errors.JWSInvalid ||
      error instanceof errors.JWTInvalid ||
      error instanceof errors.JOSEAlgNotAllowed ||
      error instanceof errors.JOSENotSupported ||
      error instanceof errors.JWKSNoMatchingKey
    )
      return { ok: false };
    throw error;
  }
}

/** One resolver per issuer/process. URL is trusted configuration, never input. */
export function createResourceTokenVerifier(config: {
  issuer: string;
  audience: string;
  jwksUrl: string;
}): (jwt: string) => Promise<ResourceTokenResult> {
  const url = new URL(config.jwksUrl);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) {
    throw new TypeError(
      "resource token JWKS requires an HTTPS URL without credentials or fragment",
    );
  }
  if (!config.issuer || !config.audience) {
    throw new TypeError(
      "resource token verification requires issuer and audience",
    );
  }
  const keys = createRemoteJWKSet(url, {
    timeoutDuration: 5_000,
    cooldownDuration: 30_000,
    cacheMaxAge: 600_000,
  });
  return (jwt) =>
    verifyResourceAccessToken(jwt, {
      issuer: config.issuer,
      audience: config.audience,
      keys,
    });
}
