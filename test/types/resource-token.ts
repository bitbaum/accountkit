import {
  createResourceTokenVerifier,
  type ResourceAccessToken,
} from "../../src/auth/resource-token.js";
import {
  createManagers,
  type Managers,
  type SessionUser,
} from "../../src/auth/managers.js";
import { AccountPanel } from "../../src/auth/react.js";
import type { ComponentProps } from "react";

const verify = createResourceTokenVerifier({
  issuer: "https://identity.example.test",
  audience: "https://vault.example.test/api/ai",
  jwksUrl: "https://identity.example.test/oauth/jwks.json",
});
async function caller(jwt: string): Promise<ResourceAccessToken | null> {
  const result = await verify(jwt);
  return result.ok ? result.token : null;
}
const managers: Managers<SessionUser> = createManagers({ run: async () => [] });
const deletedPath: ComponentProps<typeof AccountPanel>["deletedPath"] =
  "/account-deleted";
export { caller, managers, deletedPath };
