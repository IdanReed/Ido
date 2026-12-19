import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { createOidcProvider } from "./oidcProvider";
import type { GoogleFlow } from "./tables";

const issuer = "https://idp.example.com/application/o/app/";
const config = {
  clientId: "client",
  clientSecret: "secret",
  appUrl: "https://app.example.com",
  oidc: { issuer, name: "Example" },
};
const flow: GoogleFlow = {
  id: "state",
  secretHash: "hash",
  status: "launched",
  intent: "signin",
  nonce: "nonce",
  pkceVerifier: "v".repeat(43),
  expiresAt: Date.now() + 600_000,
};
async function rejects(promise: Promise<unknown>, message?: string) {
  let error: unknown;
  try {
    await promise;
  } catch (cause) {
    error = cause;
  }
  expect(error).toBeInstanceOf(Error);
  if (message) expect((error as Error).message).toContain(message);
}
const signer = await generateKeyPair("RS256");
const stranger = await generateKeyPair("RS256");
const jwk = {
  ...(await exportJWK(signer.publicKey)),
  kid: "key",
  alg: "RS256",
};

const idToken = (
  claims: Record<string, unknown> = {},
  key: CryptoKey = signer.privateKey,
) =>
  new SignJWT({
    iss: issuer,
    aud: "client",
    sub: "subject",
    email: "person@example.com",
    email_verified: true,
    nonce: "nonce",
    ...claims,
  })
    .setProtectedHeader({ alg: "RS256", kid: "key" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(key);

function idp({
  token = () => idToken(),
  metadata = {},
  discoveryStatus = () => 200,
}: {
  token?: () => Promise<string>;
  metadata?: Record<string, unknown>;
  discoveryStatus?: () => number;
} = {}) {
  const requests: Request[] = [];
  const fetcher = async (url: string, init?: RequestInit) => {
    const request = new Request(url, init);
    requests.push(request);
    const { pathname } = new URL(request.url);
    if (pathname === "/application/o/app/.well-known/openid-configuration")
      return Response.json(
        {
          issuer,
          authorization_endpoint: "https://idp.example.com/authorize",
          token_endpoint: "https://idp.example.com/token",
          jwks_uri: "https://idp.example.com/jwks",
          ...metadata,
        },
        { status: discoveryStatus() },
      );
    if (pathname === "/jwks") return Response.json({ keys: [jwk] });
    if (pathname === "/token")
      return Response.json({ id_token: await token() });
    return new Response(null, { status: 404 });
  };
  return {
    requests,
    provider: createOidcProvider(config, fetcher as typeof fetch),
  };
}

test("authorization requests use discovery, PKCE, the nonce, and the configured callback", async () => {
  const { provider } = idp();
  const url = new URL(await provider.authorizationUrl(flow));
  expect(url.origin + url.pathname).toBe("https://idp.example.com/authorize");
  expect(Object.fromEntries(url.searchParams)).toEqual({
    response_type: "code",
    client_id: "client",
    redirect_uri: "https://app.example.com/api/auth/google/callback",
    scope: "openid email",
    state: "state",
    nonce: "nonce",
    code_challenge: createHash("sha256")
      .update("v".repeat(43))
      .digest("base64url"),
    code_challenge_method: "S256",
  });
});

test("verify exchanges the code with client credentials and the PKCE verifier", async () => {
  const { provider, requests } = idp();
  expect(await provider.verify("code", flow)).toEqual({
    subject: "subject",
    email: "person@example.com",
    emailAuthoritative: true,
  });
  const exchange = requests.find((request) => request.url.endsWith("/token"))!;
  expect(exchange.method).toBe("POST");
  expect(exchange.headers.get("authorization")).toBe(
    `Basic ${Buffer.from("client:secret").toString("base64")}`,
  );
  expect(
    Object.fromEntries(new URLSearchParams(await exchange.text())),
  ).toEqual({
    grant_type: "authorization_code",
    code: "code",
    redirect_uri: "https://app.example.com/api/auth/google/callback",
    code_verifier: "v".repeat(43),
  });
});

test("verify rejects a token for another audience, issuer, nonce, or signer, and unverified email", async () => {
  for (const token of [
    () => idToken({ aud: "other" }),
    () => idToken({ iss: "https://idp.example.com/application/o/other/" }),
    () => idToken({ nonce: "replayed" }),
    () => idToken({ nonce: undefined }),
    () => idToken({ email_verified: false }),
    () => idToken({ email: "not-an-email" }),
    () => idToken({ sub: "" }),
    () => idToken({}, stranger.privateKey),
  ]) {
    await rejects(idp({ token }).provider.verify("code", flow));
  }
});

test("discovery is lazy, checks the issuer, and retries after a failure", async () => {
  let status = 503;
  const flaky = idp({ discoveryStatus: () => status });
  expect(flaky.requests).toHaveLength(0);
  await rejects(flaky.provider.authorizationUrl(flow), "503");
  status = 200;
  await flaky.provider.authorizationUrl(flow);
  await flaky.provider.authorizationUrl(flow);
  expect(flaky.requests).toHaveLength(2);

  const impostor = idp({ metadata: { issuer: "https://idp.example.com/" } });
  await rejects(impostor.provider.authorizationUrl(flow), "issuer mismatch");
});
