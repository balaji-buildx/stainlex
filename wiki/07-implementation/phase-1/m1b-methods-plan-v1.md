---
title: M1b methods plan (v1) — tasks 37–44
version: 1
status: approved 2026-11-02 (D52); amended by pre-flight rulings 2026-11-03
milestone: M1b
---

# M1b Real APIs — Methods Implementation Plan (tasks 37–44)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m1-pipeline` (D40). Never push.
>
> **Execution order (D48, D50).** [Proof plan](m1b-proof-plan-v1.md) **Task 25 (research) runs first**, then
> the [types plan](m1b-types-plan-v1.md) (26–36), then this plan (37–44), then proof tasks 45–48.

**Goal:** Write every method shape the SDK model carries for **stainlex**, the open-source SDK generator
with the full functionality of Stainless and native `stainless.yml` migration: parameters from several
locations, every query `style`, presence extensions, whole bodies and non-path positionals, `$ref`s outside
`components`, authentication, pagination and spec-respecting test values.

**Architecture:** Same seams as the [types plan](m1b-types-plan-v1.md#global-constraints): the SDK model
gains a field only where a writer needs a fact it lacks; the TypeScript writer writes it and drops the
matching `UnwritableShapeKind`. The SDK runtime files under `packages/targets/typescript/runtime/` change
twice (query encoding, pages) and follow the published Stainless SDK shape (`@anthropic-ai/sdk@0.85.0`), not
generator conventions.

**Tech Stack:** as the [config plan](m1a-config-plan-v1.md); no new dependency.

**Spec:** [M1 design v1](m1-design-v1.md) §3B (F6/F21, F19, F11, F13, F35 rows), §4, §5; D29, D41, D45 in
the [decision log](../../06-decisions/decision-log-phase-1.md); [F6](../../02-spec/f06-resources-and-methods.md),
[F10](../../02-spec/f10-client-and-environments.md), [F11](../../02-spec/f11-authentication.md),
[F13](../../02-spec/f13-pagination.md), [F19](../../02-spec/f19-serialisation-and-presence.md),
[F21](../../02-spec/f21-typescript.md), [F35](../../02-spec/f35-tests-and-mock-server.md); review §2.3, §2.7;
rulings M48, M51, M56, M58, M72.

## Global Constraints

The [types plan's Global Constraints](m1b-types-plan-v1.md#global-constraints) bind this plan, plus:
- Counted lines at HEAD `99c031c`: sdk-model `endpoint-shape.service.ts` 299, `method-parameter.service.ts`
  284, `client-model.service.ts` 150; TS `client-class.service.ts` 214, `resource-method.service.ts` 137,
  `endpoint-test-file.service.ts` 209 (less after types-plan Task 26 extracts `test-value.service.ts`);
  core `target-build.service.ts` 237. Splits are named per task.
- Request serialisation stays Stainless's: no client-side validation of `pattern`, bounds or lengths
  (F19 out of scope); test values satisfy them only so Prism accepts the request.
- The Atoa check (proof plan Task 46) is evidence, never a fixture: each behaviour it needs is tested on
  `test/fixtures/acme/m1/` or a unit fixture with neutral names.

## Review Focus

1. **A method with two path parameters and a body** sends both path values in the path, the last
   positional, and neither in the body. Test in Task 37.
2. **A query parameter with no `style`** keeps Stainless's default encoding and raises nothing; only an
   explicit `style`/`explode` that differs from what is sent is reported, located. Task 38.
3. **`x-stainless-useDefault` with a `default` of the wrong type** sends nothing and raises
   `OAS/InvalidDefault` at the default. Task 39.
4. **A `cursor_url` page whose `Link` header is absent** stops after one request. Task 43.
5. **`pattern: ^[A-Z]{3}-\d{4}$` with `minLength: 8`** gives a value matching both; a pattern the generator
   cannot satisfy is a located refusal, never a test Prism rejects. Task 44.

---

### Task 37: Parameters from several locations (F6/F21, F19; Atoa: 4 of 8)

**Files:** Modify TS `services/resource-method.service.ts` (split `services/method-request.service.ts`: path,
destructuring and request options), `method-shape.service.ts`, `type-declaration.service.ts`
(`buildParamsDeclaration`), `constants/params-argument-names.constant.ts`, the owners constant; writer-kit
kind enum. Fixture `test/fixtures/acme/m1/` (a card under a customer; a list with query and body).

**Interfaces:** `MethodRequestService.renderRequest(method: IMethodModel, casing: ICasingModel, clientReference: string): string[]`.

Pinned (T25; reference SDK `versions.retrieve(version, params)`): with several path parameters only the
last is positional (the SDK model already decides this, F6); the others are fields of the params object. A
params object whose fields travel in more than one place is destructured
(`const { customerId, limit, ...body } = params`), path fields build the path, query fields go in
`query: { … }` and the rest is `body`. Each field's JSDoc is prefixed `Path param:`, `Query param:` or
`Body param:` when the object mixes locations (reference SDK). The params argument is required when any
field is. Removes `nonPositionalPathParameter` and the dead `unnamedParams` (a params object always has a
name, `MethodTypeNamingService.claimParamsTypeName` returns `string`). Narrows `paramsLocation` to header
and cookie params, owner `F10, F19 (M2)` (the parity adaptation `stripHeaderParameters` keeps them out until
M2). **Supersedes:** model-plan Task 18's "the TS half is M1b".

- [ ] **Step 1: Write the failing tests:** `customers.cards.retrieve writes retrieve(cardID, { customerId })
  and requests /customers/c1/cards/k1` (Review Focus 1); `a post with query and body sends ?page=2 and the
  body fields only`; `mixed fields carry Path param: and Query param: prefixes`; `a header param is still
  refused, owner F10, F19 (M2)`; `the acme buildable config, extended with both methods, passes its generated tests against Prism`.
- [ ] **Step 2:** `pnpm vitest run --project unit packages/targets/typescript`; FAIL. **Step 3: Implement.**
- [ ] **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(target-typescript): send params from the path, query and body together`.

### Task 38: Query `style` and `explode`, deepObject included (F19, D41; P1)

**Files:** Modify sdk-model `services/endpoint-shape.service.ts` (split `services/parameter-style.service.ts`:
style resolution and its findings), `method-parameter.service.ts` (`toParameterModel`), `interfaces/i-parameter-model.ts`,
new `enums/query-encoding.enum.ts`; runtime `runtime/src/internal/request-options.ts` (+ spec); TS
`method-request.service.ts`; [F4](../../02-spec/f04-diagnostics.md) table and catalogue.

**Interfaces:** `IParameterModel += queryEncoding: QueryEncoding | null` (`null` outside the query);
`QueryEncoding { comma, brackets }` — the encodings Stainless's defaults produce (`array_format: comma`,
`nested_format: brackets`, F19).

Pinned (T25 decides whether Stainless reads `style` at all; this is the fallback): every query parameter
resolves to the encoding Stainless's defaults send: arrays `comma`, objects `brackets` (`metadata[key]=v`).
A parameter with **no** `style` and `explode` gets that encoding silently (Review Focus 2). An explicit
`style: deepObject, explode: true` on an object, or `style: form, explode: false` on an array, matches and
is honoured. Any other explicit pair (`form` + `explode: true` on an array, `spaceDelimited`,
`pipeDelimited`, `deepObject` on a non-object, `allowReserved`) raises `Parameter/StyleNotHonoured` [W],
located at the `style` or `explode` key, saying what is sent instead; a `style` on a path, header or
cookie parameter other than its OpenAPI default raises the same. `query_settings.*` stays
`Config/NotYetHonoured` (F19, M2): non-default formats are refused, not approximated. The runtime encoder
writes nested objects as brackets, depth first in key order, instead of throwing (published runtime shape).
Clears the Atoa `metadata` query parameters. **Supersedes:** none (no M1a ruling covered `style`; this closes a
silent P1 gap).

- [ ] **Step 1: Write the failing tests:** `deepObject metadata {a: 1} sends metadata[a]=1`; `an array with no
  style sends ids=a,b and raises nothing`; `form explode true on an array raises Parameter/StyleNotHonoured at
  explode`; `pipeDelimited raises it at style`; `the runtime encodes {a: {b: 1}} as a[b]=1`.
- [ ] **Step 2:** Run the sdk-model and typescript projects; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): honour or report every query style`.

### Task 39: Presence: empty objects, sent defaults and filled constants (F19, F8; M58, review §2.3)

**Files:** Modify sdk-model `interfaces/i-model-type-reference.ts`, `services/property-extension.service.ts`
or `schema-extension.service.ts` (types plan T33), `method-parameter.service.ts`, new
`services/default-value.service.ts`; TS `type-declaration.service.ts`, `method-request.service.ts`,
`method-shape.service.ts`, `unwritable-shape-finder.service.ts`, `test-value.service.ts`, the owners constant.

**Interfaces:** `IModelTypeReference += isEmptyObject: boolean`; `IConstantTypeReference += isAutoFilled: boolean`
(`true` only for `x-stainless-const`); `DefaultValueService.checkDefault(type:
TypeReference, value: JsonValue, jsonPointer: string, context: ISpecContext): JsonValue | null`.

Pinned: `x-stainless-empty-object` writes `{}`-typed objects as `Record<string, never>` in requests and
`{}` in responses (T25), on a property, a declared model and a parameter that `$ref`s a
declared model (M58: the reference keeps the model name and sets `isEmptyObject`). `x-stainless-useDefault`
on a top-level parameter sends its `default` when the caller omits it; the SDK model checks the default
against the parameter's type (scalar kind, enum membership, constant value, array items, object keys) and
a mismatch is `OAS/InvalidDefault` [N] at the `default`, which is then ignored (`defaultValue: null`)
(review §2.3; Review Focus 3). A required or soft-required `x-stainless-const` parameter (`isAutoFilled`) is
filled by the SDK and left out of the signature (F19 rule 6); any other required constant (a 3.1 `const`, a
one-member enum) is written as a required literal-typed field the caller passes, as the reference SDK's
`type: 'base64'`. Removes `emptyObject`, `sentDefault`, `requiredConstant`
and the empty-object half of `nonObjectModel`. **Supersedes:** M58.

- [ ] **Step 1: Write the failing tests:** `an empty-object parameter $ref'ing Settings keeps Settings and is
  written`; `useDefault limit 10 sends limit=10 when omitted`; `useDefault with default 'ten' on an integer is
  OAS/InvalidDefault and sends nothing`; `a required x-stainless-const parameter is filled and not in the signature`; `a required 3.1 const is a
  required literal field`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): write empty objects, sent defaults and filled constants`.

### Task 40: Whole bodies, non-path positionals and the last F8 placements (F19, F6, F8; M48)

**Files:** Modify sdk-model `method-parameter.service.ts`, `method-binding.service.ts`,
`method-extension.service.ts`, `honoured-extensions.constant.ts`, `interfaces/i-media-type-model.ts`; TS
`method-request.service.ts`, `method-shape.service.ts`, `type-declaration.service.ts`, the owners constant.

Pinned (T25 settles the shapes): a body that is not an object (array, union, scalar, free-form object) is
one argument named `bodyParameterName`, typed by its schema and sent whole (`{ body, ...options }`), a
body with `unmergedTypes` included (types-plan Task 28's intersection); a
positional query or body parameter (`positional_params`) is an argument and is placed in the query or body.
`x-stainless-only` is read on response media types (F8 still-to-build) into `IMethodModel.responseMediaTypes`
beside the request ones, and a success media type that excludes `typescript` is refused as the new kind
`excludedResponseMediaType`, owner `F15 (M2)` (the writer rule); `x-stainless-param: false` and `x-stainless-param` on a parameter follow Task 25,
else stay `Config/NotYetHonoured` with owner F8 (M2). Removes `wholeBodyParameter`, `positionalOutsidePath`;
narrows `jsonBodyWithoutFields` to a JSON body with **no schema**, owner `F19 (M2)` (Q12's sibling: no type
to send). `excludedMediaType` moves to `F15 (M2)`: choosing another media type needs a non-JSON encoder.
**Supersedes:** M48 (if T25 settles).

- [ ] **Step 1: Write the failing tests:** `an array body writes create(items: Array<Item>) and sends the
  array`; `positional_params [cursor] on a query param writes list(cursor) and sends ?cursor=`; `x-stainless-only
  on a response media type is carried`; `a body with no schema is refused, owner F19 (M2)`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): write whole bodies and positional query and body params`.

### Task 41: Follow loader-resolved `$ref`s outside `#/components/<section>/<name>` (F1; M72)

**Files:** Modify sdk-model `services/type-reference.service.ts` (`followReferences`, split
`services/reference-resolver.service.ts` out), `endpoint-shape.service.ts` (`followReference`,
`toComponentName`), `parameter-style.service.ts`; TS `method-shape.service.ts`, the owners constant.

**Interfaces:** `ReferenceResolverService.resolve<TNode>(reference: string, context: ISpecContext): IResolvedSpecNode<TNode> | null`
(existing `IResolvedSpecNode`), one resolver for schemas, parameters, request bodies and responses.

Pinned: any local `$ref` the loader resolved (a pointer into `paths`, a nested component, a multi-file
target) is followed by JSON pointer; a dangling `$ref` stays `OAS/ReferenceNotFound`, a loop
`Schema/DirectlyReferencesSelf` or `Schema/RecursiveMustBeModel` as today, so nothing reaches the writer
unresolved. Removes `unresolvedReference` from `UnmodelledShapeKind` and `UnwritableShapeKind`.
**Supersedes:** M72.

- [ ] **Step 1: Write the failing tests:** `a parameter $ref to #/paths/~1a/get/parameters/0 is followed`; `a
  schema $ref to #/components/schemas/A/properties/b is followed`; `a dangling $ref is OAS/ReferenceNotFound and
  nothing is refused at write`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model): follow every loader-resolved local $ref`.

### Task 42: Authentication (F11 acceptance 1, F10; review §2.7)

**Files:** Modify sdk-model `client-model.service.ts` (split `services/security-scheme.service.ts`),
`interfaces/i-client-option-model.ts`, new `enums/credential-role.enum.ts`; config `honoured-keys.constant.ts`;
TS `client-class.service.ts` (split `services/client-auth.service.ts`: auth headers and query), `client-shape.service.ts`,
the owners constant.

**Interfaces:** `IClientOptionModel += credentialRole: CredentialRole | null`, `CredentialRole { value,
username, password, clientId, clientSecret }`; `isRequired` derived.

Pinned (F11 target contract): bearer sends `Authorization: <scheme_keyword ?? 'Bearer'> <value>` (acceptance
1); basic needs one `username` and one `password` option (`auth.role`, else `Security/InvalidSchemeRole` [E])
and sends `Basic base64(u:p)`, unencoded under `disable_base64`, keyword replaceable; an `apiKey` scheme
sends its value in the header `name` (query placement per T25, else refused). Several schemes without
per-endpoint security send every supplied credential (rule 4). `x-stainless-auth` is read per Task 25's Q15
outcome. `isRequired` is `false` when `nullable: true` (F10 rule 2; `client_settings.opts.*.nullable` becomes
honoured); a missing required option fails at construction naming its variable, an optional one sends no
header. **Supersedes:** "`isRequired` is always `true`" (review §2.7); M56's `x-stainless-auth` half stands.
Removes `authKeyword`; narrows `securityScheme` to OAuth2 and digest, and `multipleSecuritySchemes`
to per-endpoint security on (edition `2026-01-30`), owner `F11 (M2)`.

- [ ] **Step 1: Write the failing tests:** `f11-acceptance-1: scheme_keyword Token sends Authorization: Token
  abc`; `basic with disable_base64 sends Basic u:p`; `an apiKey header scheme sends X-Api-Key`; `bearer and
  apiKey both supplied send both headers before 2026-01-30`; `a nullable option is optional and sends nothing
  when unset`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity` (no auth
  case promoted: those are `needsRealConfig`). **Step 5:** Commit `feat(sdk-model,target-typescript): write bearer, basic and api-key auth`.

### Task 43: Pagination (F13; F8 acceptance 1 for `x-stainless-pagination-property`; M51, M56)

**Files:** Create sdk-model `interfaces/i-pagination-{scheme,property,method}-model.ts`,
`enums/pagination-kind.enum.ts`, `services/pagination.service.ts`; runtime `runtime/src/core/pagination.ts`;
TS `services/pagination-file.service.ts`. Modify config `honoured-keys.constant.ts`, `sdk-model-builder.service.ts`,
`interfaces/i-{sdk-model,method-model}.ts`, TS `method-request.service.ts`, `runtime-files.service.ts`.

**Interfaces:**
```ts
export interface IPaginationSchemeModel { name: string; kind: PaginationKind; paramLocation: ParameterLocation;
  continuesOnEmptyItems: boolean; properties: readonly IPaginationPropertyModel[] }
export interface IPaginationPropertyModel { purpose: string; path: readonly string[]; fromHeader: string | null;
  isTopLevelArray: boolean; isRequired: boolean }
export interface IMethodPaginationModel { schemeName: string; itemType: TypeReference }
// ISdkModel += paginationSchemes; IMethodModel += pagination: IMethodPaginationModel | null
```
Pinned (F13): `pagination` (one scheme or a list), its six kinds, `request`/`response` property maps with
their `x-stainless-pagination-property` blocks (`purpose`, `from_header`, `is_top_level_array`,
`required`), `param_location`, `continue_on_empty_items`; the purpose table and F13's five `Pagination/*`
and three `Method/*` codes; `list_*` (and `list`, UNCONFIRMED) auto-matched when exactly one scheme fits,
`paginated: true | <name>`. All six kinds are written in TypeScript (D54). TypeScript writes one page class per scheme in `src/core/pagination.ts`
(`AbstractPage`, `PagePromise`, the reference SDK's shape, T25) and the method returns
`PagePromise<<Scheme><Item>, Item>` with lazy `for await` iteration and `hasNextPage()`/`getNextPage()`.
Configs without `pagination` change nothing (`Pagination/NotConfigured` [N]; the parity config has none,
so `wire.models.list.page-result` stays an M2 expected failure). **Supersedes:** M51, M56's pagination
half.

- [ ] **Step 1: Write the failing tests:** `f13-acceptance-1` … `f13-acceptance-5` against a local stub HTTP
  server (3 requests for 25 items; `has_more: false` stops; `cursor_url` with `from_header: Link` follows and
  stops when absent, Review Focus 4; an empty page stops unless `continue_on_empty_items`; `list_cards`
  matched); `is_top_level_array reads the body as the items`; `a purpose on the wrong kind is
  Pagination/UnusedPurposeConfig`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(sdk-model,target-typescript): paginate list methods`.

### Task 44: Test values that respect the spec (F35, D41)

**Files:** Modify TS `services/test-value.service.ts` (types plan T26), new `services/pattern-value.service.ts`,
`unwritable-shape-finder.service.ts`; writer-kit kind enum; the owners constant. Delete the parity
adaptation `dropBoundsExcludingZero` (`test/parity/anthropic-0.85.0/adaptations.ts`).

**Interfaces:** `PatternValueService.generate(pattern: string, minLength: number | null, maxLength: number | null): string | null`.

Pinned (enums and unions are types-plan T26–T27): formats `uri` `https://example.com`, `email`
`user@example.com`, `uuid` `00000000-0000-4000-8000-000000000000`, `date` `2024-01-01`, `date-time`
`2024-01-01T00:00:00Z` (stainlex's values; test literals are not public surface, D15). Numbers: `0` when in
bounds, else the inclusive bound, an exclusive bound plus 1 (integer) or the midpoint (number). Strings:
the field name padded with `x` to `minLength`, cut to `maxLength`. `pattern` wins over format: the generator
walks the regex taking the first alternative, the first class member (`[a-z]` → `a`, `\d` → `0`, a negated
class the first printable ASCII outside it) and each quantifier's minimum, then raises the first unbounded
quantifier until `minLength` holds; the result must pass `new RegExp(pattern, 'u').test`, else `null`.
Arrays: `max(minItems, 1)` items, capped at `maxItems` (`0` gives `[]`). A `null` (lookaround, back-reference,
unsatisfiable lengths) is a new kind `testValue`, owner `F35 (M2)`, located at the schema (Review Focus 5).
**Supersedes:** parity amendment §10's `dropBoundsExcludingZero` and F35's M0 "values from types only" limit.

- [ ] **Step 1: Write the failing tests:** `^[A-Z]{3}-\d{4}$ gives AAA-0000`; `the same with minLength 8 still
  matches`; `a lookahead pattern is refused as testValue`; `limit minimum 1 gets 1`; `uuid, email, date-time
  values`; `minItems 2 gives two items`; `without dropBoundsExcludingZero the parity build case passes`.
- [ ] **Step 2:** Run; FAIL. **Step 3: Implement.** **Step 4:** PASS; `pnpm check`; `pnpm test:parity`. **Step 5:** Commit `feat(target-typescript): derive test values from formats, bounds and patterns`.

---

## Names to confirm

| Kind | Proposed | For |
|---|---|---|
| Diagnostic | `Parameter/StyleNotHonoured` [W], stainlex-only (no catalogue code covers `style`) | T38 |
| Diagnostic | reuse `OAS/InvalidDefault` [N] for a useDefault mismatch | T39 |
| Unwritable kind | `testValue` (owner `F35 (M2)`); `excludedResponseMediaType` (owner `F15 (M2)`); removed `unnamedParams` (unreachable) | T44, T40, T37 |
| Owner moves | `paramsLocation` → `F10, F19 (M2)`; `jsonBodyWithoutFields` (no schema) → `F19 (M2)`; `excludedMediaType` → `F15 (M2)`; `securityScheme`, `multipleSecuritySchemes` → `F11 (M2)` | T37, T40, T42 |
| Code | `MethodRequestService`, `ParameterStyleService`, `QueryEncoding`, `DefaultValueService`, `ReferenceResolverService`, `SecuritySchemeService`, `ClientAuthService`, `CredentialRole`, `PaginationService`, `PaginationKind`, `PaginationFileService`, `PatternValueService` | T37–T44 |
| Field | `IParameterModel.queryEncoding`; `IModelTypeReference.isEmptyObject`; `IConstantTypeReference.isAutoFilled`; `IClientOptionModel.credentialRole`; `IMethodModel.responseMediaTypes`, `pagination`; `ISdkModel.paginationSchemes` | T38–T43 |

## Research tasks under D38

Researched in [proof plan Task 25](m1b-proof-plan-v1.md#task-25-the-d38-research-q11q15-and-every-m1b-unknown).

| Item | Fallback | Follow-up if the fallback proves wrong |
|---|---|---|
| Mixed-location request shape (query + body destructuring) | `query: {…}`, rest `body` | **37-R1:** write the published shape in `MethodRequestService` |
| Does Stainless read `style`/`explode`? | defaults sent; explicit mismatch `Parameter/StyleNotHonoured` [W] | **38-R1:** honour each documented style in `ParameterStyleService` and the encoder, dropping the Warning for those |
| `x-stainless-empty-object` TypeScript type | `Record<string, never>` request, `{}` response | **39-R1:** write the published type |
| Whole-body and non-object body shape; `x-stainless-param: false` | one argument named `bodyParameterName`; param keys refused | **40-R1:** rename or reshape the argument; honour `x-stainless-param` placements |
| `x-stainless-auth` under `components.securitySchemes` (Q15); `apiKey` in query | read both, config wins; query refused | **42-R1:** drop the spec reading (`OAS/ExtensionMisplaced`) or write the query placement |
| `default`-only response; schemaless JSON response (Q12) | `Response/OnlyDefaultResponse` [E]; `unknown` with `Schema/TypeMissing` [W] | **40-R2:** apply Stainless's handling in `EndpointShapeService` |
| `Endpoint/NotSpecified` versus `Endpoint/IsIgnored` (Q15) | `IsIgnored`; `NotSpecified` reserved | **40-R3:** raise `NotSpecified` where the research shows, in `EndpointAccountingService` |
| Page classes and `list` matching | reference SDK `core/pagination.ts`; `list` matched | **43-R1:** reshape the generated page classes; stop matching plain `list` |

## Self-review

- **Coverage.** Design §3B: F6/F21 T37; F19 T37–T40 (query and body, deepObject, empty object, useDefault,
  non-path positionals, non-object bodies); F11 T42; F13 T43; F35 T44 (enum first value in types T26). Pending
  work §1: every F19, F11, F13, F35 bullet; M72 T41. Review §2.3 T39, §2.7 `isRequired` T42. Atoa findings:
  query+body and two path params T37, `metadata` deepObject T38 (the union and `Metadata` findings are
  types-plan T27, T30).
- **Finder kinds.** Removed: `nonPositionalPathParameter`, `unnamedParams` (T37); `emptyObject`, `sentDefault`,
  `requiredConstant` (T39); `wholeBodyParameter`, `positionalOutsidePath` (T40); `unresolvedReference` (T41);
  `authKeyword` (T42). Narrowed with an M2 owner: `paramsLocation`, `jsonBodyWithoutFields`,
  `securityScheme`, `multipleSecuritySchemes`; moved: `excludedMediaType`. Added: `testValue`, `excludedResponseMediaType`.
- **Not covered, loud by design.** `multipleOf` and `uniqueItems` are not modelled; a spec using them makes
  Prism reject the generated test, so `build` fails with `TestCommandError`, never silently.
- **Type consistency.** `method-request.service.ts` (T37) is extended in T38–T40 and T43;
  `test-value.service.ts` comes from types-plan T26; `parameter-style.service.ts` (T38) is reused by T41.

## Errata (Task 25 research)

Task 25 researched these rows on 2026-11-02 ([open questions](../../06-decisions/open-questions.md)
Q11–Q29; [raw evidence 09](../../99-method/raw/09-m1b-research.md)). A fallback that the research confirms,
or leaves unconfirmed, keeps its plan text and needs no follow-up.

| Follow-up | State | What the research found |
|---|---|---|
| **39-R1** | **active** | `x-stainless-empty-object` is a named empty interface, `<Parent>.<Property>` (`EveryoneRule.Everyone {}`), in both request and response types. It is not `Record<string, never>`. Seen in Cloudflare against a nearby spec |
| **40-R1** | **active** (parameter placement) | `x-stainless-param` on a parameter, through its schema, renames the argument (Anthropic `anthropic-beta` becomes `betas`). Honour it on parameters; M24 is superseded. If the parity build already writes `betas`, this only widens M24's wording. Whole non-object bodies and `false` were not seen, so that part of the fallback stands |
| **40-R2** | **active** (schemaless DELETE only) | A DELETE whose JSON success response has no schema returns `APIPromise<void>` and sends `Accept: */*`. The evidence is two Cloudflare DELETEs, checked against a nearby spec. Every other verb keeps Task 23's `unknown` with `Schema/TypeMissing` until a non-DELETE example is seen (UNCONFIRMED). A `default`-only response is unconfirmed, so `Response/OnlyDefaultResponse` stays |
| 37-R1 | inactive | Confirmed: `const { include, ...body } = params`, sent as `query: { include }, body`. With two path parameters, the last is positional |
| 38-R1 | inactive | No source mentions `style` or `explode`; `query_settings` drives encoding |
| 40-R3 | inactive | `Endpoint/NotSpecified` and `Endpoint/IsIgnored` share one trigger, and what decides between them is unconfirmed |
| 42-R1 | inactive | Confirmed: `x-stainless-auth` is read on `components.securitySchemes`, and the config's `security_schemes` overrides it. An `apiKey` in the query is documented, but no TypeScript output was found. Inputs for T42: Anthropic merges the API-key header before the bearer token, and per-endpoint security is the default from edition 2026-01-30 |
| 43-R1 | inactive | A page class is the PascalCased scheme `name` (Knock `EntriesCursor`). Plain `list` is matched, because real configs opt it out with `paginated: false` |

## Pre-flight rulings

The [M1b pre-flight rulings v1](m1b-preflight-rulings-v1.md) (2026-11-03) override this page where they disagree.
