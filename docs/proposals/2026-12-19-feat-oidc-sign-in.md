# Sign in with a generic OpenID Connect provider

## Problem

A self-hosted server behind an identity provider (Authentik, Keycloak,
Authelia, …) can only offer passwords or Google. Its users already have an
account at the provider and want to use it here.

## Scope

- Server settings `WBD_OIDC_ISSUER`, `WBD_OIDC_CLIENT_ID`,
  `WBD_OIDC_CLIENT_SECRET` and `WBD_OIDC_PUBLIC_APP_URL` (all or none), plus
  an optional button label `WBD_OIDC_NAME` (default `SSO`).
- Sign-in, sign-up, connecting and disconnecting the provider in Account
  settings, and desktop sign-in: everything Google sign-in does today.

Out of scope: several providers on one server, group or role mapping,
RP-initiated logout, front-channel ID tokens.

## Decisions

- One external provider per server: OIDC or Google, never both. Startup
  refuses both. Two at once would need a provider column on users and flows;
  no one has asked for it.
- OIDC reuses the Google flow end to end: the flow table, callback route
  (`/api/auth/google/callback`), desktop loopback, and the user's
  `googleSubject` / `googleEmail` fields. Only the provider (`authorizationUrl`,
  `verify`) differs, so nothing in the flow's security model changes.
- Discovery is lazy and cached, retried after a failure, so startup never
  depends on the provider being up.
- The ID token comes from the token endpoint (authorization code + PKCE, client
  secret over HTTP Basic) and is verified against the provider's JWKS with
  `jose`: issuer equals the configured one exactly, audience is the client ID,
  the nonce matches, and `email_verified` is true.
- The provider's verified email is authoritative (a new account starts with a
  confirmed email). The operator chose to trust that provider.
- Changing the issuer orphans existing links. Users sign in with their password
  and connect again, or the operator clears the stale `googleSubject` rows.
- The UI names the provider from `WBD_OIDC_NAME`. Google keeps its text and
  mark.

## Surfaces

Web and desktop share the sign-in and Account settings components; desktop
already opens the server's launch URL, so it needs no change. No v1 API, sync
or schema change: `getAuthConfig` gains the provider's kind and name. Docs:
`docs/google-auth.md` and the self-hosting page.
