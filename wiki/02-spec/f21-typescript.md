---
id: F21
title: TypeScript target
status: in-progress
area: target
phase: 1
depends_on: [F3, F10, F11, F12, F13, F14, F15, F16, F17, F18, F19, F20]
stainless_keys: [targets.typescript, targets.typescript.package_name, targets.typescript.options.browser, targets.typescript.options.browser.state, targets.typescript.options.browser.message, targets.typescript.options.browser.headers, targets.typescript.options.node_migration, targets.typescript.options.node_migration.previous_version, targets.typescript.options.node_migration.migrated_version, targets.typescript.options.enable_treeshaking, targets.typescript.options.package_manager, targets.node, targets.node.package_name, targets.node.options.browser.state, x-stainless-typescript-use-array-suffix]
---

# F21 — TypeScript target

**Area: target · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature is the TypeScript target writer: it turns the SDK model into a TypeScript SDK that runs on
Node, Deno, Bun and edge runtimes with **zero runtime dependencies** and native `fetch`
([P4](../01-principles/principles.md)). It is the first target to ship, so it is also the reference
implementation of the [target contract](f20-target-contract.md).

**Must do**
- **Supported runtimes.** Emit code that runs on Node 18+, Deno 1.28+, Bun 1.0+, Cloudflare Workers,
  Vercel Edge and Nitro 2.6+, and compiles under TypeScript 4.9+ with `moduleResolution` `bundler` or
  `NodeNext`, as Stainless documented ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
  Stainless-generated SDKs in the wild state Node 20+ (lithic-node, anthropic-sdk-typescript) or 22+
  (openai-node), so the floor stainlex emits for a migrated SDK is the floor that SDK already
  advertises; the documented 18+ is the default for new SDKs.
- **Zero dependencies.** The SDK depends on nothing at runtime, with two conditional exceptions:
  - `standardwebhooks`, only when a `webhook_unwrap` method exists ([F17](f17-webhooks.md)), as
    Stainless output did ([lithic-node](https://github.com/lithic-com/lithic-node));
  - `ws` as an optional peer dependency, only when a `websocket` method exists ([D23](../06-decisions/decision-log-phase-1.md)).
- **Formatting.** Output is formatted with Prettier 3, run in-process at a pinned version, which is the
  formatter Stainless's own TypeScript SDKs use ([D24](../06-decisions/decision-log-phase-1.md)).
- **Package layout**, matching lithic-node at v0.143.0:
  - `src/client.ts` (the client class), `src/index.ts`, `src/resources/**` (one file or folder per
    resource), `src/core/*` (public runtime pieces: API promise, errors, pagination, uploads),
    `src/internal/*` (private helpers), `src/lib/` (custom code, never written by the generator).
  - `api.md`, `README.md` and repo scaffolding from [F34](f34-readme-and-repo-scaffolding.md); tests from
    [F35](f35-tests-and-mock-server.md).
  - Dual ESM (`.mjs`) and CommonJS (`.js`) output with an `exports` map, and a Deno tsconfig.
- **Idioms.**
  - `new Client({ apiKey, environment })`; each option falls back to its environment variable.
  - Every method takes its params object, then an optional per-call options object (`maxRetries`,
    `timeout`, `signal`, headers). `client.withOptions({...})` returns a configured copy.
  - Models are **types only** (interfaces and discriminated unions), never runtime classes. Property
    names keep their wire casing ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
  - Methods return an `APIPromise` that resolves to the parsed body and also exposes
    `.asResponse()` and `.withResponse()`.
- **Browser use.** `options.browser.state` controls browser support. `disallow` throws on construction in
  a browser. `dangerous_allow` requires the caller to pass `dangerouslyAllowBrowser: true`. `allow`
  permits it. `options.browser.message` customises the error text and `options.browser.headers` adds
  headers to browser requests.
- **Tree-shaking.** `options.enable_treeshaking: true` adds per-resource subpath imports and a
  `src/tree-shakable.ts` entry point. It is off unless set.
- **Package manager.** `options.package_manager` selects pnpm or yarn for the repo scripts. The default
  is yarn under `typescript.2025-10-08` and pnpm from `typescript.2025-10-10`
  ([F3](f03-editions.md)).
- **Migration from `node`.** `targets.node` is read as `targets.typescript` and raises
  `Migration/DeprecatedTarget` (Warning); setting both is Fatal. `options.node_migration.previous_version` and
  `migrated_version` generate `MIGRATION.md` describing the move.
- **Legacy naming.** The `x-stainless-typescript-use-array-suffix` extension, owned by
  [F8](f08-openapi-extensions.md), must be honoured exactly here, because SDKs that used it already
  export those names. M1b task 33 names an inline array item that carries it as its property's
  singular plus `Item` (Cloudflare's `Request.RequestItem`; erratum 33-R2). On a declared model it
  is `Config/NotYetHonoured`, because no source shows what it does to a name the config gives.
- **MCP server.** `options.mcp_server` adds `packages/mcp-server`; it is specified by
  [F31](f31-mcp-server.md).

**Runtime features in TypeScript**

| Feature | How it surfaces |
|---|---|
| [F10](f10-client-and-environments.md) Client and environments | Constructor options object; `environment: 'sandbox'`; `baseURL` and `<PREFIX>_BASE_URL` |
| [F11](f11-authentication.md) Authentication | `apiKey`-style options read from `<PREFIX>_API_KEY` and friends; OAuth client credentials cached in the client |
| [F12](f12-retries-timeouts-idempotency.md) Retries, timeouts, idempotency | `maxRetries`, `timeout` (ms) on client and call; idempotency header generated automatically when configured; per-call `idempotencyKey` (confirmed in lithic-node `RequestOptions`, [D24](../06-decisions/decision-log-phase-1.md)) |
| [F13](f13-pagination.md) Pagination | `for await (const item of client.x.list())`; `page.hasNextPage()`, `page.getNextPage()` |
| [F14](f14-streaming-and-websockets.md) Streaming and WebSockets | `stream: true` overload returns an async-iterable `Stream`; `break` or `AbortSignal` cancels |
| [F15](f15-file-uploads.md) Uploads | `toFile()`, `File`, `fetch` `Response`, `fs.ReadStream` |
| [F16](f16-errors.md) Errors | `APIError` with `BadRequestError` … `InternalServerError`, `ConflictError` for 409, `APIConnectionError`, `APIConnectionTimeoutError` |
| [F17](f17-webhooks.md) Webhooks | `client.webhooks.unwrap(body, headers)` and a verify-only method; names follow config |
| [F18](f18-escape-hatches.md) Escape hatches | `.asResponse()`, `.withResponse()`, `client.get/post(path, opts)`, `fetch` and `fetchOptions`, `logLevel` and `<PREFIX>_LOG` |
| [F19](f19-serialisation-and-presence.md) Serialisation | `undefined` omits, `null` sends null; unknown response fields kept on the object |

**Stainless behaviour honoured**
- `targets.typescript.package_name` (required) is the npm name, which is public surface
  ([config reference](https://www.stainless.com/docs/reference/config/)).
- `options.browser.{state, message, headers}`, `options.node_migration.{previous_version,
  migrated_version}`, `options.enable_treeshaking` and `options.package_manager` behave as above
  ([TS docs](https://www.stainless.com/docs/sdks/typescript/)).
- **Conflict, UNCONFIRMED:** the config reference allows only `pnpm` and `yarn` for `package_manager`,
  while the TypeScript page also mentions `npm`. Stainlex accepts all three and raises a Note for `npm`.
- **Conflict, UNCONFIRMED:** the TypeScript page calls `disallow` the default browser state for most
  SDKs, while anthropic-sdk-typescript behaves as `dangerous_allow`. Stainlex defaults to `disallow`;
  a migrated config states its value explicitly.
- Publishing to npm and JSR (`publish.npm`, `publish.jsr` and their sub-keys) is owned by
  [F39](f39-publishing.md).
- References: [TypeScript target](../03-stainless-reference/targets/typescript.md),
  [config reference](../03-stainless-reference/config-reference.md),
  [key mapping — targets](../04-migration/key-mapping-targets.md).
- `targets.node.package_name` and `targets.node.options.browser.state` are read as their
  `targets.typescript` equivalents ([machine schema](https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json)).

**Known divergences** — none recorded for TypeScript. It is the baseline the
[F20 divergence table](f20-target-contract.md) compares the other targets against.

**Out of scope**
- React Native support beyond what polyfills allow, which Stainless also left to the user.
- A runtime validation layer (Zod or similar). Stainless SDKs did not validate responses at runtime.

**Evidence**
- https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (Stainless's machine config schema, Wayback capture of 2026-05-17), retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/typescript/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/editions/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (tag v0.143.0), retrieved 2026-10-28.
- https://github.com/anthropics/anthropic-sdk-typescript, retrieved 2026-10-28.
- Notes: [raw 06 §2](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 02 §2](../99-method/raw/02-sdk-runtime-and-targets.md).

**Acceptance**
1. The generated SDK passes the [F20](f20-target-contract.md) conformance suite on Node 18, Node 22,
   Deno and Bun.
2. `npm ls --prod` on the built package lists no dependencies when no webhook method is configured.
3. **Public-surface parity, structural checklist** against lithic-node v0.143.0 and
   anthropic-sdk-typescript: the same `src/` layout; a default-exported client class taking one
   options object with `apiKey` read from `<PREFIX>_API_KEY`; the same error class names; `for await`
   auto-paging plus `hasNextPage()`/`getNextPage()`; `.asResponse()`/`.withResponse()`; a per-call
   options second argument.
4. The output-parity check ([output parity](../04-migration/output-parity.md)) passes against the last
   Stainless build of a migrated TypeScript SDK.
5. A config with `targets.node` alone builds the same output as the equivalent `targets.typescript` and
   raises `Migration/DeprecatedTarget`.
6. With `options.browser.state: disallow`, constructing the client in a browser-like environment throws
   the configured `message`.

**M0 status** (2026-10-29, `in-progress`). Rulings G*n* are in
`.superpowers/sdd/m0-generation-plan-v1/progress.md`.
- **Built:** `TypeScriptWriter`, its runtime files, the client, resource and type files, and Prettier
  formatting in-process. The runtime files are written fresh to lithic-node v0.143.0's public surface,
  not copied from it (G20); `src/core/api-promise.ts` is a plain `Promise` subclass until M2 (G23).
- **Parity divergence.** Generated tests import the client from `../../src/index`, not by package name,
  because the writer cannot see `package_name`. Target knowledge that sits in core and artefacts is
  reworked in the first M1 tasks (G47).
- **Pending confirmation.** The generated-file header,
  `// File generated from our OpenAPI spec by stainlex <version>.`, has no cited source and awaits the
  user's confirmation of its wording.

**M1b status** (2026-11-03, task 37, parameters from several locations). A params argument is named
`body` or `query` when every field travels there, as before, and `params` when its fields travel in
more than one place or any of them builds the path. A `params` argument is destructured in the
method (`const { customer_id: customerID, dry_run: dryRun, ...body } = params;`): path fields build
the path, query fields go in `query: { … }` and the rest is the `body`; with no body the rest is the
`query`; a params argument none of whose fields is required is read as `params ?? {}`. The
destructured key is the wire name and its local is the camelCased name the path template uses.
Each field's doc comment starts with `Path param:`, `Query param:` or `Body param:` when the object
mixes locations, followed by the description in the reference SDK
([observed](../03-stainless-reference/typescript-output-observed.md), AN). The SDK model carries no
parameter description yet, so the comment is the prefix alone: that bare form is not observed,
UNCONFIRMED (D38). A params field that would be a reserved word or a name the method already uses
(`params`, `options`, `body`, `query`, a positional parameter, another field's local) as its
destructured local is refused (`Unsupported/NotYetWritten`, owner F21 (M2)), not renamed: how Stainless
renames it is UNCONFIRMED (D38). A cookie parameter is still refused
(`Unsupported/NotYetWritten`, owner F19 (phase 2)). A header parameter is written (task 49).

**M1b status** (2026-11-03, task 43, pagination). Departures from the reference SDK's public
surface (`@anthropic-ai/sdk@0.85.0`), each forced by stainlex's own runtime:
- `<pkg>/core/pagination` holds `AbstractPage`, `PagePromise` and `PageRequestOptions` but not the
  per-scheme page classes, which the reference keeps there. The runtime owns that file (ruling R25),
  so the classes are generated into `src/pagination.ts`, which re-exports `./core/pagination`:
  `<pkg>/pagination` matches the reference's (ruling T43-b).
- `core/pagination.ts` also exports `PageConstructor`, the constructor type of a page class, which
  the reference spells `new (...args: any[]) => PageClass` inline.
- `APIResponseProps`, `sendRequest` and `defaultParseResponse(props)` live in
  `internal/request-options.ts`, where the reference keeps `defaultParseResponse(client, props)` in
  `internal/parse.ts`; stainlex has no `parse.ts` yet.
- A generated page constructor takes `body: unknown` and casts it; `PagePromise` sets
  `Symbol.species` to `Promise`, because the runtime's `APIPromise` is executor-based; `has_next_page`
  is checked in `nextPageRequestOptions()`, so `getNextPage()` raises on the last page (F13 contract 4).

**M1b status** (2026-11-04, task 48). M1b wrote in TypeScript the shapes its plans name (tasks 26–44), bar those its rulings moved to M2:
enums, unions, compositions, params models, index signatures, sub-resource models, naming overrides,
the array suffix, deprecation, target inclusion, parameters from several places, query styles,
presence extensions, whole bodies, authentication, pagination and spec-respecting test values. The
acme M1 fixture's `stainless.yml` builds with no Error, compiles under the SDK's flags and as a
plain-`strict` consumer (ruling R35), and its generated tests pass against Prism (`test/e2e/m1b-real-apis.e2e.spec.ts`). The
Anthropic 0.85.0 parity cases pass (40 passed, 2 skipped; task 45). No unwritable-shape kind is owned
by M1b any more, checked for every kind by `unwritable-shape-owners.constant.spec.ts` (ruling R29).
Task 48 wrote the last one, a declared model whose schema is another model, as a type alias
(UNCONFIRMED, D38, [Q33](../06-decisions/open-questions.md)), and removed the `nonObjectModel` kind. Left for M2: none of acceptance 1–6
is claimed yet; the shapes refused with owner F21 (M2) (`httpMethod`, `unsafeLocalName`,
`intersection`, `hiddenModel`, `excludedModelUsed`, `filePathCollision`, `clientMemberCollision`,
`nestingDepth`); and parameter descriptions after the `Path param:` prefix ([pending work](../05-roadmap/pending-work.md) §2).

**M1b close, review** (2026-11-04, task 48 fix round 1). A type alias cycle between declared models
(`type A = B; type B = A | null`, TS2456) is refused as `aliasCycle`, owner F21 (M2), name to confirm.
The lone-`allOf` alias form waits on the user's choice ([Q33](../06-decisions/open-questions.md)).

---

**Depends on:** [F3](f03-editions.md), [F10](f10-client-and-environments.md),
[F11](f11-authentication.md), [F12](f12-retries-timeouts-idempotency.md), [F13](f13-pagination.md),
[F14](f14-streaming-and-websockets.md), [F15](f15-file-uploads.md), [F16](f16-errors.md),
[F17](f17-webhooks.md), [F18](f18-escape-hatches.md), [F19](f19-serialisation-and-presence.md),
[F20](f20-target-contract.md)
**Applies:** [P1, P2, P4, P7, P9](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

**Ruling 2026-11-05** (M1b names page, [D57](../06-decisions/decision-log-phase-1.md)). The kind
`unsafeLocalName` is split: it keeps a reserved or already used local name, and the new
`duplicateParamsField` takes two params fields of one name. Both are owned by F21 (M2), so the list of
F21 (M2) shapes above gains `duplicateParamsField`. In the second split the same day, `intersection`
keeps `allOf` parts that declare one property with different types, and the new
`indexSignatureConflict` takes a property or signature that does not fit a composed model's index
signature, and extra properties beside a part no object can merge. It is owned by F21 (M2), so the
list also gains `indexSignatureConflict`.

**2026-11-05 (D2, T2 and T3): request types.** Two changes to the TypeScript public surface (P2), both
from the SDK model:
- A params type, and the inline types nested in a request body, leave out a property marked `readOnly`
  in an inline `allOf` entry beside its `$ref`, as [F19](f19-serialisation-and-presence.md) rule 7 says;
  before, such a field was a required member (`id: string & string`). A `readOnly` reached only through
  a `$ref`'s target does not remove the field (ruling 2026-11-05, fix round 1). See the F19 note of the
  same date.
- A property a `required` names is now required (`?` dropped) when the `required` sits beside a lone
  `allOf` entry, beside a `oneOf` or `anyOf` (on every object variant, or the one entry it collapses
  to), or in a `$ref`'d `allOf` entry while another entry declares the property. A `required` name no
  entry declares adds no property (ruling 2026-11-05). Both readings are stainlex's own, UNCONFIRMED
  against Stainless. When the entry or a variant is a declared model or a shared type (normalizer V2),
  its type is unchanged: a use is written `Model`, and a declared model that is such an `allOf` stays
  D56's alias `type X = Model` (`| null` when nullable). Only the test value requires the names of it
  (fix rounds 1 and 2, I4 and N1).

**2026-11-06 (D5, T12 and T13): `Accept` and empty JSON bodies.** Both rules are stainlex's own,
UNCONFIRMED against Stainless.
- **`Accept` (T12).** A method whose success media type is not `application/json` in essence, such as
  `application/scim+json`, sends that media type, as the spec writes it, in `Accept`. It is merged under
  the caller's headers with `buildHeaders`, as the 40-R2 `Accept: '*/*'` is, on plain and paginated
  calls alike. Before, it sent the runtime default `application/json`, which a mock serving only
  `application/scim+json` refused with 406 (benchmark: "Unable to find content for application/json").
  The 40-R2 case still sends `*/*`. The `Content-Type` of such a body is still `application/json`,
  which Prism accepts.
- **Empty JSON body (T13).** The runtime's `parseResponse` resolves a JSON response to `undefined` when
  its `content-length` is `0` or its body is empty, instead of failing in `response.json()`. The exact
  code of Stainless's published runtime is UNCONFIRMED.

**Status note, 2026-11-06 (M2a step 0, D61).** The runtime reference is now **`@anthropic-ai/sdk` 0.85.0**,
not lithic-node v0.143.0, at three places on this page: the package layout ("matching lithic-node at v0.143.0"),
acceptance 3 (the structural checklist against lithic-node v0.143.0 and anthropic-sdk-typescript) and the M0
status line ("written fresh to lithic-node v0.143.0's public surface"). The layout and the checklist are read
against Anthropic 0.85.0; the M0 status line records what M0 did and stays as written. Evidence:
[TypeScript output observed](../03-stainless-reference/typescript-output-observed.md#m2a-runtime-evidence-2026-11-06).

**Status note, 2026-11-07 (M2b task 84, MB-15, D72).** The TypeScript runtime and driver were run on Node
22.23.4 and Bun 1.2.19 through `stainlex conformance --runtime`: **15/15 scenarios passed on each**, with no
failure and so no runtime fix needed. Node 18 and Deno are gaps until M3 (D72). The runtime-by-scenario record
is on [F20](f20-target-contract.md); the matrix covers only the scenarios that exist now (`escapeHatches`,
`harness`, `serialisation`), and it widens as the M2b feature tasks add the other rows.

**Status note, 2026-11-07 (M2c task 103, acceptance 5).** `targets.node` is read as `targets.typescript`.
Config validation renames the block after the schema passes and raises `Migration/DeprecatedTarget`
(Warning) at `targets.node`. When `targets.typescript` is also set, the same code is raised as a Fatal at
`targets.node`, nothing is renamed, and the run stops before the SDK model. `targets.node` and
`targets.node.package_name` are honoured. The block's other keys keep their owners' findings, judged as
their `targets.typescript` twins': `publish.npm` stays F39's and `options.mcp_server` stays F31's. The
unhonoured-key report reads the `node` name as `typescript` through `nodeTargetSynonyms`, which moved from
sdk-model into config. `targets.node.options.browser.state` moves to task 117 with the browser guard
(controller amendment 2).

The block's `edition` is not carried over. `node.2025-10-08` is not a `typescript` edition, so the target
resolves to the oldest `typescript` edition. Whether Stainless's `node` target built anything different is
UNCONFIRMED ([compatibility mode §5](../04-migration/compatibility-mode.md)). `test/e2e/m2-typescript-target.e2e.spec.ts`
builds the acme M1 fixture under each name. Every file is byte-identical except one line: the `.stats.yml`
`config_hash`, which hashes the config file's own bytes (D24).

**Status note, 2026-11-07 (M2c task 104, M2-Q34).** A missing `package_name` is now a config error, not a
shape the target cannot write. The schema requires `targets.node.package_name` unless the target is
skipped, as it already did for `targets.typescript`. The finding is `Config/SchemaViolation` (Error) with
key path `targets.node.package_name`, located at the `targets.node` line. The `noPackageName` unwritable-shape
kind and its F34 owner entry are deleted. Writers are picked only from the config's enabled targets, so no
config without `targets.typescript` or `targets.node` writes TypeScript (conformance builds from its own
`stainless.yml` too). Two guards stay as internal faults: the artefacts' `MissingPackageNameException`
and the endpoint test file's `UnwritableSdkModelException`, because no user input reaches either one.

**Status note, 2026-11-07 (M2c task 103, fix).** A `targets.node.edition` is still not carried over, but
it is no longer dropped silently (P1). The `Migration/DeprecatedTarget` Warning names the value, for
example "…read as targets.typescript, without its edition node.2025-10-08", and the fix asks the user
to delete it. The edition mapping itself stays UNCONFIRMED.
**Status note, 2026-11-07 (M2b task 87, MB-15, D72).** The matrix was rerun with all 117 scenarios and all 12
rows covered. Node 22.23.4 passed 117/117. Bun 1.2.19 passed 112/117 at first: Bun's built-in `ws` passes a
close reason as a string, so four websocket scenarios failed. `e66d194` fixed that in `internal/ws/node-socket.ts`
and Bun then passed 116/117. The one left, `uploads/f15-acceptance-5`, is a 32 MiB streamed download that stalls
after its first 64 KiB on Bun. Its cause is not found; owner: the M3 runtime-matrix work (D72). Node 18 and Deno
are gaps until M3. The full table is on [F20](f20-target-contract.md).

**Status note, 2026-11-07 (M2c task 117, acceptance 6; M2-Q26, TS-9).** The browser guard is built.
- `targets.typescript.options.browser.state`, `.message` and `.headers` are honoured, and so is
  `targets.node.options.browser.state`, through its `targets.typescript` twin once the node target is renamed
  (task 103). The SDK model holds them as `IClientModel.browser`. Unset is `disallow` (M2-Q26).
- `disallow` writes a private `#assertBrowserAllowed()` that the constructor calls; in a browser-like
  environment it throws `<Client>Error` with `message`, or stainlex's own text naming the risk (UNCONFIRMED:
  Stainless's default text is not known, and the reference SDK's is not copied). `dangerous_allow` adds the
  `dangerouslyAllowBrowser` option, and the check passes when it is `true`; the option is read from `opts`, so a
  `withOptions` copy keeps it. `allow` writes no check, no option and no import.
- Browser-like means a `window` holding a `document`, and a `navigator`, read on every call by the runtime's
  `isRunningInBrowser` (`internal/detect-platform.ts`). Node 21+'s `navigator` alone, and Deno 1's `window`
  without a `document`, are not browser-like.
- `headers` are sent only from a browser-like environment, as one spread after the platform headers in the
  client's own group, whatever `omit_stainless_headers` says. A default header or header option of the same
  name, written after it, wins (OD-24; UNCONFIRMED). A value that is not a string is `Config/NotYetHonoured`.
- Where `dangerouslyAllowBrowser` sits in `ClientOptions` is UNCONFIRMED: it follows the per-SDK options and
  `baseURL`, while the reference SDK declares it after `defaultQuery`.
- Proof: scenarios `client/f21-acceptance-6` (fixture `browser`) and `client/f21-browser-dangerous-allow`
  (fixture `browser-dangerous-allow`, name UNCONFIRMED), through the harness extension `client.browserLike`;
  and `browser-guard.acceptance.spec.ts`. The Anthropic parity config states `dangerous_allow`.

**Status note, 2026-11-07 (M2c task 120, acceptance 1; D72, TS-13).** The runtime matrix was rerun on task 105's
dual ESM/CommonJS build, through `stainlex conformance --target typescript --runtime <executable>`, one runtime
at a time. The suite now holds 119 scenarios (117 at M2b task 87; M2c added two). Nothing was installed or fetched.
`f21-acceptance-1` in `test/e2e/m2-typescript-target.e2e.spec.ts` records one entry per runtime, a gap when it is
absent, and asserts only that Node 24 (the runtime stainlex runs on) fails nothing (D64).

| Runtime | Passed | Failed | Cause |
|---|---|---|---|
| Node 24.16.0 (default) | 119 | 0 | none |
| Node 22.23.4 (nvm) | 119 | 0 | none |
| Bun | not run | not run | gap: not on `PATH`; M2b's 1.2.19 install is gone from this machine |
| Deno | not run | not run | gap: not on `PATH` |
| Node 18 | not run | not run | gap, as before |

No scenario regressed against the CommonJS-only build: Node 22 held 117/117 and now holds 119/119. The Bun
`uploads/f15-acceptance-5` stall (32 MiB download, owner M3) cannot be re-measured here, so it stays open. Bun,
Deno and Node 18 are held for M3's Linux CI (D72). No core change was made: the driver's compile step
was not extended to offer the ESM build, because no runtime that needs it (Deno) was present.

Flake note, same date: an earlier run of the same matrix, taken while other lanes loaded the machine, failed
3 scenarios on Node 24 (`f18-acceptance-1`, `f18-acceptance-4`, `harness-smoke-1`) and 1 on Node 22
(`f19-acceptance-1-b`). All four pass when rerun alone and the full matrix then passed 119/119 on both, so the
cause is load, not the dual build. The failure text was not captured on that run; the record now keeps it.

**Fix round 1, 2026-11-07 (M2c task 120).** The matrix code moved to `test/e2e/e2e-runtime-matrix.ts`. The rules:
- A timeout, an exit other than `0` or `1`, or output that is not a conformance result, on Node 22, Bun or Deno,
  is recorded as that runtime's `error` and never thrown, so it cannot fail the Node 24 gate (D64). Each full
  run has a 600 s ceiling (it was 240 s).
- The gate is Node of the running major alone, and it asserts an empty `failures` list, so the failure text shows
  in the message. A Node scenario that fails the first pass is rerun once on its own through `--scenario`. If it
  then passes, it is recorded as `flaky` with the first failure's text and does not fail the gate. If it fails
  again, the gate fails.
- Each run writes `matrix.json` to its own `mkdtemp` directory, `test/e2e/.tmp/m2-typescript-target/f21-acceptance-1-<random>/`,
  and the test prints the path. The directory is kept (git-ignored scratch) because the record is the run's evidence.
- Node 22 is found only through nvm-windows (`NVM_HOME` or `%LOCALAPPDATA%` + a backslash + `nvm`), so on Linux it
  is a recorded gap until M3 gives it a lookup.

**2026-11-08 (M2c task 116, status note): the "F21 (M2)" kinds are re-owned to phase 2.** M2 closes with these
shapes still refused as `Unsupported/NotYetWritten`; no source shows what Stainless writes for any of them, so
each keeps its refusal (P1) and waits for F21 in phase 2. Each is UNCONFIRMED (D38). Where a line above says
"owner F21 (M2)", read "F21 (phase 2)":
- `httpMethod`: a verb the client has no helper for.
- `unsafeLocalName`: a params field or argument with a reserved or reused local name (the `body` collision is
  separate and is written).
- `duplicateParamsField`: two params fields of one name that no rename separates (a query and a body field of
  one name are keyed apart already, TS-3).
- `intersection`: `allOf` parts that declare one property with different types.
- `indexSignatureConflict`: an index signature no widening satisfies. Cloudflare's 9 findings over 6
  cloudforce-one tag-category methods all reach `cloudforce-one-events_FieldDefinition.element`, an object with
  `additionalProperties: true` beside an `allOf` of its own recursive `$ref`. The pinned read (6dbe1fc4) holds no
  cloudforce-one resource, so no reference form exists to copy (OD-60).
- `aliasCycle`, `hiddenModel`, `excludedModelUsed`, `filePathCollision`, `clientMemberCollision`, `nestingDepth`:
  the layout and naming shapes TS-4 lists.
- `fileInDeclaredModel` goes to F15 (phase 2): typing the file as `Uploadable` inside a declared model was not
  attempted, and no source shows how Stainless writes a declared model that holds an upload.
- Name collisions: `Errors`, `JSONLDecoder` and `Stream` join the reserved type names, so a nested type never
  takes one, and a model or top-level resource named `Errors`, `JSONLDecoder`, `Stream` or `VERSION` is refused as
  `clientMemberCollision`, because the client file imports each of those names.
- A union that loses every variant to the `typescript` target is no longer refused: its holder (a property, a
  body field or a union variant) is omitted from the written model like an excluded member
  (`MemberExclusionService`). The kind `emptyUnion` is deleted. No observed instance exists.

**2026-11-08 (M2c task 116 fix round 1, OD-72): empty unions are omitted where a holder can be omitted, refused where not.**
This corrects the 2026-11-08 task 116 note above, which said the kind `emptyUnion` was deleted.
- A property, body field, parameter or union variant whose union loses every variant to `typescript`, or a list of
  such unions, is omitted from the written model, as an excluded member is.
- Where nothing can be omitted (a response type, `additionalProperties`, an unmerged part, or a declared model that is
  a union), the shape is refused as `Unsupported/NotYetWritten` of kind `emptyUnion`, owner F21 (phase 2), and is
  never written as an empty or stray `|` type (P1). No source shows what Stainless writes there (UNCONFIRMED, D38).
- A model or top-level resource named `Errors`, `JSONLDecoder`, `Stream` or `VERSION` is refused as
  `clientMemberCollision` with the text "collides with a runtime export of the SDK". It is refused wherever it is
  declared, whether or not that layout imports the name: conservative, UNCONFIRMED.

**M2c status (2026-11-08).** Branch `m2c-typescript`; the notes above for tasks 103, 104, 116, 117 and 120 are not repeated. Hashes are lane commits (the ledger `m2c-typescript-plan-v1/progress.md` gives merges; `task-NNN-report` is under `.superpowers/sdd/m2c-typescript-plan-tasks-*-v1/`).
- **Built.** Evidence rows and the Anthropic compile case (tasks 100, 101; OD-45, `1f7140c5`, `2d15160d`); packaging, `packageManager` and `MIGRATION.md` (105 to 107; `ec61fa5b`, `4c53dbfa`, `3314a183`, `b316d254`); `ModelWireUse` (108; OD-54, `07de5248`); `<Name>Param` variants (109; OD-58, `f16cc8fd`, merged `a6e930d9`), their index re-exports, nested namespaces and alias form (110; OD-64, `67992ff6`, merged `179b7ae2`); whole-body params (111; OD-55); `query_<name>` and `body_<name>` keys (112; OD-66, `de5f0724`, CF refusals 26 to 23); parameter descriptions as `<Location> param: <description>`, bare `<Location> param` without one (114; OD-67, OD-71, `25222189`); root exports and the client namespace, `Logger` and `LogLevel` from `client.ts` only (118, 119; OD-56, `ebe63e5b`).
- **Compile case at zero errors (task 135; OD-59).** 27 errors to 0 over 9 files, now must-pass (parity 49 passed, 3 skipped); `path` request option, `internal/builtin-types`, and a header the client always sends is left out of params (`c910a330`). Excluded: `MessageStream`, `BetaMessageStream` (TS-1), `completions` (OD-51.1).
- **Acceptance.** 1 partly met (Bun, Deno, Node 18 are M3 gaps, D72); 2 met (`f21-acceptance-2`); 3 and 4 not in M2c (M3, task-140-brief); 5 met (`m2-typescript-target`); 6 met (`client/f21-acceptance-6`). Proof run and benchmark: [parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md) §15 and [M1b benchmark page](../07-implementation/phase-1/m1b-benchmark-v1.md).
- **UNCONFIRMED** (stainlex's own readings): the `node` target and edition mapping (103); the browser guard's message and placement (117); `tsc-multi`, `dist-deno`, `fix-index-exports` (105); `$client` types in the client namespace (118); task 111's forms; task 108's walk rules; task 112's wire form, where Cloudflare sends the prefixed body field and stainlex sends the plain name (OD-66); OD-59's client-managed header; the Cloudflare `tag_category` cause (OD-60).
- **Re-owned.** OD-60 (113) and task 116's kinds are above; OD-62 (139a, `08e048be`) names no F21 kind. **Open:** acceptance 3 and 4, `enable_treeshaking`, the deprecated-parameter form (OD-69), NDJSON bodies (task-140-brief); Bun, Deno, Node 18 and the Bun `uploads/f15-acceptance-5` stall (D72); a header sent by an auth scheme (`x-api-key`) stays a params field until the parity config has an auth block (OD-59 follow-up, M3); names awaiting the user: `ModelWireUseService`, `wireUse`, `toParamVariant`, `isPropertyWritten`, `resolveFieldScope`, `findModel`, `paramVariantTypeNameClash` (OD-58), `ParamsFieldNamingService`, `TestValueListService`; `client-file.service.ts` is at 297 of 300 lines (task-118-report).
