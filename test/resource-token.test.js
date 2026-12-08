import { before, test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from "jose";
import {
  verifyResourceAccessToken,
  createResourceTokenVerifier,
} from "@bitbaum/accountkit/auth/resource-token";

const issuer = "https://identity.example.test";
const audience = "https://vault.example.test/api/ai";
const now = new Date("2026-12-01T12:00:00Z");
const seconds = now.getTime() / 1000;
let privateKey, keys;
before(async () => {
  const pair = await generateKeyPair("RS256");
  privateKey = pair.privateKey;
  const jwk = await exportJWK(pair.publicKey);
  keys = createLocalJWKSet({
    keys: [{ ...jwk, alg: "RS256", kid: "rotation-a", use: "sig" }],
  });
});
const claims = (overrides = {}) => ({
  iss: issuer,
  aud: audience,
  sub: "linked-actor",
  client_id: "app-a",
  exp: seconds + 600,
  scope: "ai.discover ai.use ai.use",
  ...overrides,
});
const sign = (payload) =>
  new SignJWT(payload)
    .setProtectedHeader({ alg: "RS256", kid: "rotation-a" })
    .sign(privateKey);
const verify = (jwt, overrides = {}) =>
  verifyResourceAccessToken(jwt, { issuer, audience, keys, now, ...overrides });

test("returns only verified identity, client, scopes and expiry; never arbitrary claims", async () => {
  const result = await verify(
    await sign(
      claims({ email: "private@example.test", rawKey: "synthetic-secret" }),
    ),
  );
  assert.deepEqual(result, {
    ok: true,
    token: {
      subject: "linked-actor",
      clientId: "app-a",
      scopes: ["ai.discover", "ai.use"],
      expiresAt: seconds + 600,
    },
  });
});

for (const [label, change] of [
  ["other issuer", { iss: "https://other.example.test" }],
  ["login token audience", { aud: "app-a" }],
  ["other resource", { aud: "https://vault.example.test/api/mcp" }],
  ["expired", { exp: seconds - 61 }],
  ["future not-before", { nbf: seconds + 61 }],
  ["missing expiry", { exp: undefined }],
  ["missing actor", { sub: undefined }],
  ["empty actor", { sub: " " }],
  ["missing OAuth client", { client_id: undefined }],
  ["non-string OAuth client", { client_id: 1 }],
  ["non-string scopes", { scope: ["ai.use"] }],
]) {
  test(`refuses ${label}`, async () =>
    assert.deepEqual(await verify(await sign(claims(change))), { ok: false }));
}

test("no scopes means no permissions, rather than a default broad grant", async () => {
  const result = await verify(await sign(claims({ scope: undefined })));
  assert.equal(result.ok, true);
  assert.deepEqual(result.token.scopes, []);
});

test("tampering, unsigned and algorithm-confusion tokens do not pass", async () => {
  const jwt = await sign(claims());
  const parts = jwt.split(".");
  parts[1] = Buffer.from(
    JSON.stringify(claims({ sub: "other-owner" })),
  ).toString("base64url");
  assert.deepEqual(await verify(parts.join(".")), { ok: false });
  const unsigned = [
    Buffer.from('{"alg":"none"}').toString("base64url"),
    parts[1],
    "",
  ].join(".");
  assert.deepEqual(await verify(unsigned), { ok: false });
  const hmac = await new SignJWT(claims())
    .setProtectedHeader({ alg: "HS256" })
    .sign(
      new TextEncoder().encode("synthetic-secret-at-least-thirty-two-bytes"),
    );
  assert.deepEqual(await verify(hmac), { ok: false });
});

test("malformed and oversized tokens are refused before looking up keys", async () => {
  let lookedUp = false;
  const spy = async () => {
    lookedUp = true;
    throw new Error("not reached");
  };
  for (const jwt of ["", "a.b.c", "x".repeat(16_385)])
    assert.deepEqual(await verify(jwt, { keys: spy }), { ok: false });
  assert.equal(lookedUp, false);
});

test("key-service failure propagates instead of becoming an invalid-login refusal", async () => {
  const unavailable = new Error("synthetic issuer outage");
  await assert.rejects(
    () =>
      verifyResourceAccessToken("eyJhbGciOiJSUzI1NiJ9.e30.eA", {
        issuer,
        audience,
        keys: async () => {
          throw unavailable;
        },
        now,
      }),
    (error) => error === unavailable,
  );
});

test("issuer/audience and secure JWKS location are mandatory trusted configuration", async () => {
  await assert.rejects(() => verify("anything", { issuer: "" }), TypeError);
  await assert.rejects(() => verify("anything", { audience: "" }), TypeError);
  for (const jwksUrl of [
    "http://identity.example.test/keys",
    "https://user:pass@identity.example.test/keys",
    "https://identity.example.test/keys#fragment",
  ]) {
    assert.throws(
      () => createResourceTokenVerifier({ issuer, audience, jwksUrl }),
      TypeError,
    );
  }
});
