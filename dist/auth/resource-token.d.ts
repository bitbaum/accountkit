/**
 * Resource-bound OAuth access tokens, shared by protected application APIs.
 * A successful login is not a spending grant. The host must still resolve the
 * subject through its explicit identity link and check its own active grant,
 * model allowlist and budget for the returned client id on every request.
 */
import { type JWTVerifyGetKey } from "jose";
export type ResourceAccessToken = {
    subject: string;
    clientId: string;
    scopes: readonly string[];
    expiresAt: number;
};
export type ResourceTokenResult = {
    ok: true;
    token: ResourceAccessToken;
} | {
    ok: false;
};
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
export declare function verifyResourceAccessToken(jwt: string, options: ResourceTokenOptions): Promise<ResourceTokenResult>;
/** One resolver per issuer/process. URL is trusted configuration, never input. */
export declare function createResourceTokenVerifier(config: {
    issuer: string;
    audience: string;
    jwksUrl: string;
}): (jwt: string) => Promise<ResourceTokenResult>;
//# sourceMappingURL=resource-token.d.ts.map