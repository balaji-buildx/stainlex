---
title: Go output observed in public Stainless SDKs (v1, part 8)
sources:
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
  - https://github.com/lithic-com/lithic-go/tree/008aeaf
  - https://github.com/OneBusAway/go-sdk/tree/f279718bf2808d8b49ca2d25869fc4aa97094c5a
retrieved: 2026-11-22
---

# Go output observed (v1, part 8): authentication, OAuth and idempotency

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md), [5](go-output-observed-v1-5.md),
[6](go-output-observed-v1-6.md) and [7](go-output-observed-v1-7.md). The keys H, A and L, the citation form and the
provenance rule of part 1 apply. O is OneBusAway go-sdk `f279718`, a v1 SDK. Everything is paraphrased, and nothing
from these repositories was executed.

Task 458 writes the credential options that task 451 left as "stores its value and sends nothing". The writer sends
**every supplied credential on every request** (F11 contract 4), so per-endpoint security stays refused.

## What the pins show

| Shape | Citation |
|---|---|
| A bearer option stores a `string` and sets the lowercase `authorization` header from `Bearer %s` | H option/requestoption.go:270-275; A option/requestoption.go:279-285 |
| An API key in a header stores a `string` and sets the header with the value alone, a `RequestOptionFunc`: `Authorization` in L, `X-Api-Key` in A | L option/requestoption.go:276-282; A option/requestoption.go:271-277 |
| An API key in the query is a `PreRequestOptionFunc` that refuses an empty value, stores a `*string`, returns when the request does not exist yet, and sets the query parameter with `WithQuery` | O option/requestoption.go:269-281 |
| The `RequestConfig` field of that key is a `*string`; every other option's is a `string` | O internal/requestconfig/requestconfig.go:225; A, H, L requestconfig.go:221-226 |
| The retry loop reuses one request, so a header set while the options are applied is sent by every attempt | H internal/requestconfig/requestconfig.go:430-444 |
| No pinned Go SDK declares an idempotency key made by the client: L's `Idempotency-Key` is a header **parameter** of two methods | L card.go:54-55, 1324; L financialaccount.go:58-59, 604 |
| Neither H nor A nor L nor O has an OAuth2 or a basic option | grep of the five caches, 2026-11-22 |

## What is written, and its basis

- **Bearer, and an OAuth2 scheme with no client-credentials `tokenUrl`:** the pinned shape (`<keyword> %s`; the keyword
  is `x-stainless-auth`'s `scheme_keyword`).
- **API key in a header:** the pinned shape, with the header named as the scheme's `name`, verbatim. That the header
  is spelled as the scheme spells it is **UNCONFIRMED**: neither A's nor L's pinned spec declares the scheme (A's cached
  spec has no `securitySchemes`), so `Authorization` and `X-Api-Key` cannot be traced to a `name`.
- **API key in the query:** O's shape, with the name of the parameter. It is a v1 pin; the same shape on v2 is
  **UNCONFIRMED**. Whether the pointer, the empty-value check and the `PreRequestOptionFunc` come from the query
  placement or from the option being read outside a request is **UNCONFIRMED** (part 7 names both readings).
- **Basic** (F11 contract 3): `*string` username and password options; whichever is applied second sends the header.
  The default word is written by `http.Request.SetBasicAuth`; another `scheme_keyword` replaces `Basic` in what it
  writes; `disable_base64` sends `<keyword> username:password`. No Go pin: **UNCONFIRMED**, written to the contract.
  The pointers (O's `*string` pattern) let an empty password be a value.
- **OAuth2 client credentials** (F11 contract 6): **UNCONFIRMED**, no Go pin, written to the contract.
  - The client id's option stores the id. The client secret's option stores the secret and adds a middleware
    (`option.WithMiddleware`) and owns a token manager. Options applied more than once for one call (a variable
    read from the environment, an explicit option, a per-call option) add a middleware each, but the outermost one
    serves the call and the others pass it on, so a client has one token cache and one token request however often
    the option is applied.
  - The token is fetched on the first request that needs it, shared by concurrent callers (one fetch), kept per
    credential pair and scope set, and replaced 30 s before `expires_in`. `expires_in` counts only as a JSON number;
    any other value (or none) keeps the token until the server rejects it.
  - The token request is a form `POST` of `grant_type=client_credentials` and the root list's scopes (sorted, joined
    by spaces), with HTTP Basic over the form-encoded id and secret (RFC 6749 §2.3.1). It goes through
    `requestconfig.ExecuteNewRequest` with the call's HTTP client, retry count and timeout, so the retry policy of F12
    applies, it carries the idempotency key like any other POST (F12 contract 9), and a failure is the normal
    `*apierror.Error`. It carries none of the client's other credentials, headers or user middleware
    (**UNCONFIRMED**). The token request and the call share one per-attempt timeout, because the fetch runs under the
    attempt's context.
  - A failed token request ends the call: it has had its own retries, so the call does not retry it again (the
    request's retry count is set to 0). A 503-forever endpoint gets 3 token requests at the default retry count, a
    400 gets 1.
  - A 401 to a call that sent a token discards that token and sends the call again, once, with a fresh one; a second
    401 is the normal error, and so is a 401 for which no fresh token can be had. A call whose body cannot be read
    again is not sent again.
  - A client id or secret that is unset or empty sends nothing.
  - A `tokenUrl` that is relative is resolved against the base URL (UNCONFIRMED, as in the SDK model).
- **Idempotency** (F12 contract 7): **UNCONFIRMED**, no pin shows a client-made key in Go. Every request other than a
  `GET` that does not carry the header gets `stainless-go-retry-<uuid4>`, a UUID v4 from `crypto/rand`, set where the
  request is built (`NewRequestConfig`), so the key is made once per call, every attempt clones the request, and the
  OAuth token request gets one too. A key the caller sets with `option.WithHeader` replaces it. The `go` in the prefix
  is the runtime's own language token (H internal/requestconfig/requestconfig.go:71), the prefix is UNCONFIRMED (F12).
  No public name is added: the generator is private to `internal/requestconfig`.
- **Where it is written:** the option functions are in `option/requestoption.go`; the OAuth manager is the generated
  `option/oauth.go` and the key's generator is `internal/requestconfig/idempotency.go`, called from the
  `request-defaults` slot of `requestconfig.go`, each file only when the SDK needs it. Both are listed in the runtime
  provenance under the contract clause.

## What stays refused

- **A digest scheme** and **an API key in a cookie**: no pin, no contract rule beyond TypeScript's.
- **`scheme_keyword` on an API key** and **`disable_base64` beside anything but basic**: the writer would drop the key.
- **Two schemes that write the same header (compared case-insensitively) or query parameter**, because the later would
  replace the earlier (F11 contract 4). Bearer, basic and an OAuth2 token all write `authorization`. TypeScript
  refuses the same pair under a non-per-endpoint edition.
- **A scheme that two options of one role supply.** TypeScript sends the first bound option and Go the last applied,
  which depends on the order and on the environment, and no pin shows either.
- **Operations whose credentials no option supplies**: an operation that needs authentication and has no alternative
  whose schemes are all supplied (TypeScript's `missingCredentialOption`).
- **Per-endpoint security**, as before. (Lifted by task 458-P; see the note below.)

## Note 2026-11-22: per-endpoint security and final token failures (task 458-P)

No pinned Go SDK (H, A, L, O, K) has per-endpoint security, so nothing here is observed: it follows
[F11](../02-spec/f11-authentication.md) contract 5 and the TypeScript and Python writers, and it is UNCONFIRMED. The
public surface does not change. Every new name is in `internal/requestconfig`, which Go's `internal/` rule keeps out of
reach of SDK users.

- **The method.** Under per-endpoint security a method writes one more line after `opts = slices.Concat(r.Options,
  opts)`: `opts = append(opts, requestconfig.WithSecurity(<alternatives>))`. Each alternative is a
  `requestconfig.SecurityAlternative{"<Scheme>": <scopes or nil>}`, and an operation with no effective security sends
  `{}`. The line departs from H's method body.
- **The selection** (`internal/requestconfig/security.go`, written only under per-endpoint security). `WithSecurity` is
  the last option, so every credential option has been applied when it runs: the client's, the environment's and the
  call's. It picks the first alternative whose options are all set: a `string` that is not empty, a `*string` that is
  not nil, and both of an OAuth2 pair. For every set scheme the alternative does not name, it then removes from that
  scheme's header or query parameter only the value the scheme's option sent. Each `securitySchemes` row carries that
  value, written from the same formula as the option's body, so the pinned option bodies stay byte-for-byte. A declared
  parameter or a caller's `option.WithHeader` of the same name is still sent, as TypeScript (`client-base.ts:919-936`)
  and Python (`_base_client.py:387-392, 609-617`) send it: they never add an unselected scheme, and remove nothing
  (fix round 1, review B1). With no alternative set, the call fails before any
  request with a plain `error`, `no credentials for this request: set option.WithX, or option.WithY and
  option.WithZ`; the wording is UNCONFIRMED. A request that gives no alternatives, such as `client.Get` or the token
  request, sends what it did before.
- **OAuth2.** The token middleware sends a token only when the selection names the scheme, and asks for that
  alternative's scopes. Without a selection it asks for the root list's scopes. The selected alternative is a
  `RequestConfig` field, and `Clone` keeps it for the next page.
- **A same-name query parameter while the query key is set (UNCONFIRMED).** The pinned query-key body sets its
  parameter with `WithQuery`, which replaces a declared query parameter of that name before `WithSecurity` runs. On an
  operation that does not select the scheme, the declared value is then lost. While the key is unset, the parameter is
  sent.
- **Still refused.** Two schemes that write one header or query parameter stay refused under every edition. Both
  pinned bodies `Set` the one header, so the earlier option's value is gone before the selection runs. TypeScript lifted
  this under per-endpoint security.
- **A failed token request** (review N1). The middleware returns `requestconfig.FinalError`
  (`internal/requestconfig/finalerror.go`, written with `option/oauth.go`). `send` returns the wrapped error unchanged,
  without retrying, through the `retry-decision` slot of `requestconfig.go`. It matches with `errors.As`, so a user
  middleware that wraps the error does not defeat it, and the `retry-imports` slot adds `errors`. Without a token
  manager both slots hold H's own lines, so the file does not change. This replaces zeroing the call's `MaxRetries`, which did not reach a later
  auto-paging page.

## Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md), [5](go-output-observed-v1-5.md),
  [6](go-output-observed-v1-6.md) and [7](go-output-observed-v1-7.md).
- [F11](../02-spec/f11-authentication.md), [F12](../02-spec/f12-retries-timeouts-idempotency.md),
  [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 458).
