import { createHash } from "node:crypto";
import { createRemoteJWKSet, customFetch, jwtVerify } from "jose";
import { z } from "zod";
import type { GoogleConfig } from "./config";
import { resolveGoogleAppUrl } from "./config";
import type { GoogleProvider } from "./provider";
import type { GoogleFlow } from "./tables";

const metadataSchema = z.object({
  issuer: z.string(),
  authorization_endpoint: z.url(),
  token_endpoint: z.url(),
  jwks_uri: z.url(),
});
const tokenSchema = z.object({ id_token: z.string() });
const claimsSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.email(),
  email_verified: z.literal(true),
});
const timeout = () => AbortSignal.timeout(10_000);

export function createOidcProvider(
  config: GoogleConfig & { oidc: NonNullable<GoogleConfig["oidc"]> },
  fetcher: typeof fetch = fetch,
) {
  const { issuer } = config.oidc;
  let discovery:
    | Promise<
        z.infer<typeof metadataSchema> & {
          keys: ReturnType<typeof createRemoteJWKSet>;
        }
      >
    | undefined;
  // Lazy, so the server starts while the provider is down; a failure is retried.
  const discover = () =>
    (discovery ??= (async () => {
      const response = await fetcher(
        `${issuer.replace(/\/$/, "")}/.well-known/openid-configuration`,
        { signal: timeout() },
      );
      if (!response.ok)
        throw new Error(`OIDC discovery failed with ${response.status}`);
      const metadata = metadataSchema.parse(await response.json());
      if (metadata.issuer !== issuer)
        throw new Error(
          `OIDC issuer mismatch: configured ${issuer}, provider reports ${metadata.issuer}`,
        );
      return {
        ...metadata,
        keys: createRemoteJWKSet(new URL(metadata.jwks_uri), {
          [customFetch]: fetcher,
        }),
      };
    })().catch((error: unknown) => {
      discovery = undefined;
      throw error;
    }));
  const redirectUri = (flow: GoogleFlow) =>
    `${resolveGoogleAppUrl(config, flow.appUrl)}/api/auth/google/callback`;

  // The flow shows users one generic error; this is where operators see why.
  const logged = async <T>(step: string, run: () => Promise<T>) => {
    try {
      return await run();
    } catch (error) {
      console.warn(
        `[OIDC] ${step} failed:`,
        error instanceof z.ZodError
          ? z.prettifyError(error)
          : error instanceof Error
            ? error.message
            : error,
      );
      throw error;
    }
  };

  return {
    authorizationUrl: (flow) =>
      logged("Authorization", async () => {
        const url = new URL((await discover()).authorization_endpoint);
        url.search = new URLSearchParams({
          response_type: "code",
          client_id: config.clientId,
          redirect_uri: redirectUri(flow),
          scope: "openid email",
          state: flow.id,
          nonce: z.string().parse(flow.nonce),
          code_challenge: createHash("sha256")
            .update(z.string().parse(flow.pkceVerifier))
            .digest("base64url"),
          code_challenge_method: "S256",
        }).toString();
        return url.href;
      }),
    verify: (code, flow) =>
      logged("Sign-in verification", async () => {
        const { token_endpoint, keys } = await discover();
        const basic = `${encodeURIComponent(config.clientId)}:${encodeURIComponent(config.clientSecret)}`;
        const response = await fetcher(token_endpoint, {
          method: "POST",
          headers: {
            accept: "application/json",
            authorization: `Basic ${Buffer.from(basic).toString("base64")}`,
            "content-type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            grant_type: "authorization_code",
            code,
            redirect_uri: redirectUri(flow),
            code_verifier: z.string().parse(flow.pkceVerifier),
          }),
          signal: timeout(),
        });
        if (!response.ok)
          throw new Error(`OIDC token exchange failed with ${response.status}`);
        const { id_token } = tokenSchema.parse(await response.json());
        const { payload } = await jwtVerify(id_token, keys, {
          issuer,
          audience: config.clientId,
        });
        if (!flow.nonce || payload.nonce !== flow.nonce)
          throw new Error("Invalid OIDC nonce");
        const claims = claimsSchema.parse(payload);
        // The operator trusts this provider's verified email.
        return {
          subject: claims.sub,
          email: claims.email,
          emailAuthoritative: true,
        };
      }),
  } satisfies GoogleProvider;
}
