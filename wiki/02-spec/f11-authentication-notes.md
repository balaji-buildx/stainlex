---
id: F11
title: Authentication dated notes
status: notes
area: runtime
phase: 2
depends_on: [F11]
stainless_keys: []
---

# Authentication: dated notes (M5c tasks 509 and 458)

Dated notes moved out of [Authentication](f11-authentication.md) to keep that page under the 400-line budget. Front matter and `stainless_keys` stay on the main page.

**2026-11-13 (M5c task 509): an API key in a cookie is written.**
- **Evidence.** One bannered, bot-authored SDK: `promptingcompany/sdk-typescript` `src/client.ts@37288de` (banner on line 1; the cookie scheme came in bot commit `67eb1ec`, 2026-05-15, as task 490 found with `git log -S"cookieAuth"`; not re-run here, since the pinned cache has no `.git` and the task reads no network). Single SDK, so the shape is read as exactly what that file shows:
  - the credential is a client option (`sessionToken`, `:84-86`; env `TPC_SESSION_TOKEN`, `:220`);
  - `cookieAuth` (`:375-380`) returns `buildHeaders([{ 'better-auth.session_token': this.sessionToken }])`: the cookie's name as a request header, with no prefix and no `Cookie` header;
  - `authHeaders` (`:353-359`) calls it in scheme order beside the other helpers.
- **Behaviour.** A `type: apiKey, in: cookie` scheme writes a helper named by the scheme (`toAuthHelperName`) that sends the header named by the scheme's `name`, from the option bound to it, in scheme declaration order. An unset optional option sends no header. The name is also in `#redactedLogNames`, since the runtime's fixed `cookie` entry does not cover it, and two schemes that write that header collide as `duplicateAuthHeader` like any header key. Whether a `Cookie` header is also sent, or the server needs one: UNCONFIRMED, so none is sent.
- **Still refused (`unsupportedSecurityScheme`, owner F11 (phase 2)).** A cookie name that is not an HTTP header token, because the runtime's `buildHeaders` throws on one (`openai-node-7.0.0 src/internal/headers.ts:15,78-80`). The pattern is `@stainlex/config`'s `headerNamePattern`, the one declaration, which `@stainlex/sdk-model` re-exports for the target (fix round 1). A header-located API key with a non-token name is still not checked at generate time (pending work).
- **Departures from the pinned file, kept for consistency with the header API key.** The helper writes `buildHeaders([{ '<name>': this.<option> }])` with no early `return undefined` for a `null` option; `buildHeaders` drops the header either way. `validateHeaders` still checks nothing, so the pinned file's per-header check and its "Could not resolve authentication method" message (`:341-349`) are not written.
- **Tests.** `authentication.acceptance.spec.ts`: a scheme `cookieAuth` named `better-auth.session_token` with option `session_token` writes `sessionToken` and sends `better-auth.session_token: tok` when set and nothing when unset; the value is `***` in a debug log; the helpers follow scheme order; a name `bad name` is refused. The TypeScript conformance fixtures have no cookie scheme, so no scenario was added and the determinism manifest did not move.

**Note 2026-11-22** (M5c Go task 458). The Go target sends a bearer token, an API key in a header or the query, basic credentials and OAuth2 client credentials, and sends every supplied credential on every request. Per-endpoint security, a digest scheme, an API key in a cookie, two schemes on one header or query parameter, and a misplaced `x-stainless-auth` key are refused. Only the bearer and header-key shapes have a Go pin (H, A, L); the query key has a v1 pin (O); basic and OAuth2 have none and follow this page (UNCONFIRMED). See [Go output observed, part 8](../03-stainless-reference/go-output-observed-v1-8.md).

**Note 2026-11-22** (M5c Go task 458-P, contracts 5 and 6). The Go target honours per-endpoint security. Each method gives `requestconfig.WithSecurity` its alternatives as its last option. The client sends the first alternative whose options are all set, removes from every other set scheme's header or query parameter only the value its option sent, so a declared parameter or a caller's header of the same name is still sent (fix round 1), and, if none is set, fails before sending with a plain `error` that names the option functions. The OAuth2 token is sent only when the selected alternative names its scheme, with that alternative's scopes. A failed token request ends the call through `requestconfig.FinalError` and is not retried by the call, on any page. No pinned Go SDK shows any of this, so it follows this page and the TypeScript and Python writers (UNCONFIRMED), and every new name is in `internal/`. Two divergences remain. A declared query parameter named like a query-key scheme is replaced by the key while the key is set, as the pinned option body does under every edition. Two schemes on one header or query parameter stay refused under per-endpoint security. See [Go output observed, part 8](../03-stainless-reference/go-output-observed-v1-8.md).
