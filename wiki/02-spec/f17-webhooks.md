---
id: F17
title: Webhook verification and unwrap
status: specified
area: runtime
phase: 1
depends_on: [F1, F6, F7, F10, F16]
stainless_keys: ["resources.*.methods.*.event_types", "resources.*.methods.*.webhook_key_opt", "resources.*.methods.*.webhook_key_opt.name", "resources.*.methods.*.webhook_key_opt.encoding", "resources.*.methods.*.discriminator", "resources.*.methods.*.description", "resources.*.methods.*.summary"]
---

# F17 — Webhook verification and unwrap

**Area: runtime · Phase 1 · Stainless parity: full · Free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. A **webhook unwrap** is a generated method that takes an incoming webhook request's raw body
and headers. It verifies the signature using the Standard Webhooks HMAC scheme, then parses the payload
into a typed event union. API consumers use it in their webhook handlers instead of hand-rolling
signature checks.

**Must do**
- **Declare the method.**
  - A method with `type: webhook_unwrap` can sit under any resource, and the customer chooses its name,
    e.g. `client.webhooks.unwrap`.
  - The keys are `event_types`, `webhook_key_opt`, `discriminator`, `description` and `summary`, plus
    `skip`, `only`, `deprecated` and `document` ([F6](f06-resources-and-methods.md)).
  - `description` and `summary` are documented for `websocket` methods as well. They are listed here
    once, to keep a single owner.
- **Event source.**
  - Events come from the OpenAPI 3.1 top-level `webhooks` section ([F1](f01-openapi-ingestion.md)).
  - `event_types` maps event names to webhook operations. When it is empty, names are inferred and every
    webhook operation is used.
  - Validation errors:
    - no `webhooks` section: `Webhook/OASWebhooksMissing` (Error), and the method is skipped;
    - a named operation that is missing: `Webhook/OperationNotFound` (Error);
    - a body that is not `application/json`: `Webhook/UnsupportedContentType` (Error).
- **Event union.**
  - `discriminator` (a field name, or an OpenAPI discriminator object) selects the variant.
  - The return type is a union of the event models ([F7](f07-models-and-naming.md)).
- **Key option.**
  - `webhook_key_opt` names a client option ([F10](f10-client-and-environments.md)), usually nullable
    and reading `<PREFIX>_WEBHOOK_SECRET` or similar.
  - The object form `{name, encoding}` sets `encoding` to `base64` (the default) or `utf-8`.
  - `null` or an omitted key produces an **unverified** variant that only parses. Stainless customers
    commonly declared both, e.g. `unwrap` and `unsafe_unwrap`.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Inputs.** The verified method takes the raw body (string or bytes) and the request headers.
   Re-serialised JSON is not accepted, because it breaks the signature.
2. **Required headers.**
   - `webhook-id`, `webhook-timestamp` and `webhook-signature` must all be present, matched
     case-insensitively.
   - A missing header raises a verification error naming it.
3. **Key resolution.**
   - The key is taken from the explicit argument, then the client option, then its environment variable.
   - No key raises a client error saying how to set one.
   - With `base64` encoding, an optional `whsec_` prefix is stripped and the rest is base64-decoded.
   - With `utf-8` encoding, the key's bytes are used as they are.
4. **Signature.**
   - The signed content is `<webhook-id>.<webhook-timestamp>.<raw body>`.
   - The signature is HMAC-SHA256 with the key, base64-encoded.
   - `webhook-signature` holds space-separated `v1,<sig>` entries. The webhook is accepted if **any**
     entry matches, which supports key rotation.
   - Comparison is constant-time.
5. **Timestamp.** The timestamp is Unix seconds and must be within **300 s** of the current time in
   either direction. Otherwise the SDK raises "too old" or "too new". The clock is injectable for tests.
6. **Errors.** Verification failures raise a dedicated webhook-verification error, and each language
   keeps its existing class ([F16](f16-errors.md)). Python's is `APIWebhookValidationError`, under
   `APIError`, confirmed in lithic-python `_exceptions.py`. Other targets root the class at `<Client>Error`
   until their Stainless class is confirmed.
7. **Parsing.**
   - After verification, the body is parsed as JSON into the event union by the discriminator.
   - An unknown discriminator value still parses as the union's unknown or base shape, so new event
     types do not crash the receiver ([F19](f19-serialisation-and-presence.md)).
8. **Unverified variant.** It performs step 7 only, and its docs state that it skips verification.
9. **Asymmetric `v1a` (ed25519) signatures** are out of scope until a Stainless SDK is shown to use them.

**Per-language surface**
- **TypeScript:** `client.webhooks.unwrap(body, { headers, key? })`, built on the `standardwebhooks`
  package. lithic-node delegates to that library (S27).
- **Python:**
  - `client.webhooks.unwrap(body, headers=...)`, plus the unverified variant.
  - The `standardwebhooks` dependency sits behind an extra (`<pkg>[webhooks]`), named by
    `targets.python.options.standardwebhooks_extra_name` ([F22](f22-python.md)).
- **Go:** `client.Webhooks.Unwrap(body, headers)` returning `(Event, error)`.

**Stainless behaviour honoured**
- The method keys come from S3. Declaration, the 3.1 `webhooks` source, the key option, the `whsec_`
  prefix and the verified-plus-unverified pattern come from S6.
- Webhook helpers were a **paid** Stainless feature. In stainlex they are free (P10,
  [D6](../06-decisions/decision-log.md); [pricing and tiers](../03-stainless-reference/pricing-and-tiers.md)).
- Customers chose their own method names: OpenAI uses `unwrap`/`verify_signature`, and Lithic uses
  `parse`/`parse_unsafe`/`verify_signature` ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
- The 300 s tolerance, multi-signature matching and prefix handling are **not in the Stainless docs**.
  They come from the `standardwebhooks` library (S29) that Stainless-generated code delegates to (S27).
  The Standard Webhooks spec itself says only "some allowable tolerance" (S30).
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md).

**Out of scope**
- Sending webhooks, retrying deliveries and de-duplicating by `webhook-id`. Those are receiver
  application logic.
- Non-Standard-Webhooks signature schemes, such as Stripe-style headers. They need custom code.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S6: https://www.stainless.com/docs/sdks/configure/webhooks/, retrieved 2026-10-28.
- S27: https://raw.githubusercontent.com/lithic-com/lithic-node/main/src/resources/webhooks.ts, retrieved 2026-10-28.
- S29: https://raw.githubusercontent.com/standard-webhooks/standard-webhooks/main/libraries/javascript/src/index.ts, retrieved 2026-10-28.
- S30: https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md, retrieved 2026-10-28.

**Acceptance** (conformance scenarios, using the Standard Webhooks test vectors)
1. A correctly signed payload with a `whsec_` key returns the typed event whose discriminator matches.
2. A header holding two signatures, one stale and one valid, is accepted.
3. A timestamp 301 s old raises the verification error. One 299 s old passes.
4. A body altered by a single byte raises the verification error.
5. With `webhook_key_opt: null`, only the unverified method is generated, and it parses without headers.

---

**Depends on:** [F1](f01-openapi-ingestion.md), [F6](f06-resources-and-methods.md), [F7](f07-models-and-naming.md),
[F10](f10-client-and-environments.md), [F16](f16-errors.md)
**Applies:** [P6, P7, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)
