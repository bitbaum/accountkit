Last verified: 2026-12-08

# Connected AI prerequisite

Heidi is the active application; its everyday-chat branch is undergoing its
own exact-tree verification. This package is a shared prerequisite for a later
resource-bound central AI connection, not a deployed integration.

## Implemented

Branch feat/connected-ai, based on fetched main 8bbe164 (0.32.1). Published
0.35.0 has newer management and deletion APIs. Recovered its management runtime,
public types/exports, manager table factory and AccountPanel deletedPath before
extending it. Existing runtime modules normalize identically to installed
0.35.0 under esbuild minification (verified locally, 2026-12-08); no historical
published tag was moved. Include src in future packages so source survives a
release. Recovery keeps existing SQL and role rules; it is not a policy change.

Proposed 0.36.0 adds auth/resource-token with JOSE-backed RS256 verification.
Trusted server issuer/resource/JWKS configuration, expiry/subject/client_id
required, scoped claims projected explicitly, invalid credentials refused,
issuer outages propagated for the host's availability handling. Tokens and
unknown claims are never logged. HTTPS JWKS has timeout/cache/refetch cooldown.
No provider credentials, application scopes or user data are in this module.

## Evidence

- Build passes. The new verifier declares the already-locked JOSE 6.2.12
  directly, preserving other dependency resolutions and all release-age policy.
  Focused account rendering, database-backed management (plain
  and prefixed tables) and resource-token checks: 28 passing, log
  /tmp/accountkit-connected-focused.log.
- Tests cover stale manager sessions, one-use invitations, removed inviters,
  unknown accounts, table-name injection, wrong issuer/resource, ordinary login
  audience, expired/future tokens, missing subject/client/expiry, tampering and
  algorithm confusion, claim projection, key-service failures and invalid JWKS
  configuration. Real issuer/network/browser integration remains unexercised.
- Full verify and a clean committed-tree receipt remain required before PR.
  No consumer upgrade, OAuth registration or app permission has changed.

## Remaining integration

Use this verifier upstream in Loki instead of copying its local MCP verifier
for the AI gateway. Preserve the existing MCP contract through its adapter;
its current access is not an AI spending grant. Resolve subject only through
an explicit OrangeCat link, never email, require the scope and active per-app
client grant, then reserve in the durable account-serialized ai-kit ledger
before opening/calling a provider key. Revocation and uncertain usage remain
ledger responsibilities. The HTTP host must convert issuer outages to 503 and
not log raw errors/tokens. This package does not implement consent or spending.

Release through the verified path, then the central canary rollout gate and
consumer-specific journey. No release/adoption is established by local tests.
