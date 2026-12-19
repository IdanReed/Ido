export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  appUrl: string;
  // A generic OpenID Connect provider, which then takes Google's place.
  oidc?: { issuer: string; name: string };
}

const hostedAppUrls = [
  "https://app.will-be-done.app",
  "https://app2.will-be-done.app",
];

export function resolveGoogleAppUrl(
  config: GoogleConfig,
  origin = config.appUrl,
) {
  const allowed = hostedAppUrls.includes(config.appUrl)
    ? hostedAppUrls
    : [config.appUrl];
  if (!allowed.includes(origin))
    throw new Error("Unsupported Google sign-in origin");
  return origin;
}

const secureOrLocal = (url: URL) =>
  url.protocol === "https:" ||
  (url.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname));

function parseAppUrl(variable: string, value: string) {
  const url = new URL(value);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    !secureOrLocal(url)
  ) {
    throw new Error(
      `${variable} must be an HTTPS origin (HTTP is allowed on localhost)`,
    );
  }
  return url.origin;
}

function parseOidcConfig(env: {
  WBD_OIDC_ISSUER?: string;
  WBD_OIDC_CLIENT_ID?: string;
  WBD_OIDC_CLIENT_SECRET?: string;
  WBD_OIDC_PUBLIC_APP_URL?: string;
  WBD_OIDC_NAME?: string;
}): GoogleConfig | null {
  const issuer = env.WBD_OIDC_ISSUER?.trim();
  const clientId = env.WBD_OIDC_CLIENT_ID?.trim();
  const clientSecret = env.WBD_OIDC_CLIENT_SECRET?.trim();
  const appUrl = env.WBD_OIDC_PUBLIC_APP_URL?.trim();
  if (!issuer && !clientId && !clientSecret && !appUrl) return null;
  if (!issuer || !clientId || !clientSecret || !appUrl) {
    throw new Error(
      "Set WBD_OIDC_ISSUER, WBD_OIDC_CLIENT_ID, WBD_OIDC_CLIENT_SECRET, and WBD_OIDC_PUBLIC_APP_URL together",
    );
  }
  const issuerUrl = URL.canParse(issuer) ? new URL(issuer) : undefined;
  if (
    !issuerUrl ||
    issuerUrl.search ||
    issuerUrl.hash ||
    !secureOrLocal(issuerUrl)
  )
    throw new Error(
      "WBD_OIDC_ISSUER must be an HTTPS URL (HTTP is allowed on localhost)",
    );
  return {
    clientId,
    clientSecret,
    appUrl: parseAppUrl("WBD_OIDC_PUBLIC_APP_URL", appUrl),
    // Kept as written: the ID token's `iss` must match it exactly.
    oidc: { issuer, name: env.WBD_OIDC_NAME?.trim() || "SSO" },
  };
}

export function parseGoogleConfig(
  env: {
    WBD_GOOGLE_CLIENT_ID?: string;
    WBD_GOOGLE_CLIENT_SECRET?: string;
    WBD_GOOGLE_PUBLIC_APP_URL?: string;
  } & Parameters<typeof parseOidcConfig>[0],
): GoogleConfig | null {
  const oidc = parseOidcConfig(env);
  const clientId = env.WBD_GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.WBD_GOOGLE_CLIENT_SECRET?.trim();
  const appUrl = env.WBD_GOOGLE_PUBLIC_APP_URL?.trim();
  if (!clientId && !clientSecret && !appUrl) return oidc;
  if (oidc) throw new Error("Configure Google or OIDC sign-in, not both");
  if (!clientId || !clientSecret || !appUrl) {
    throw new Error(
      "Set WBD_GOOGLE_CLIENT_ID, WBD_GOOGLE_CLIENT_SECRET, and WBD_GOOGLE_PUBLIC_APP_URL together",
    );
  }
  return {
    clientId,
    clientSecret,
    appUrl: parseAppUrl("WBD_GOOGLE_PUBLIC_APP_URL", appUrl),
  };
}
