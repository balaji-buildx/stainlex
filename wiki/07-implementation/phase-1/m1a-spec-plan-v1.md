---
title: M1a spec plan (v1) — tasks 7–13
version: 1
status: approved 2026-10-31
milestone: M1a
---

# M1a Pipeline — Spec Implementation Plan (tasks 7–13)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended)
> or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax
> for tracking. Each task ends with one commit on the local branch `m1-pipeline` (D40). Never push.

**Goal:** Take OpenAPI ingestion (F1) to full acceptance and build OpenAPI transforms (F5) for **stainlex**,
the open-source SDK generator with the full functionality of Stainless and native `stainless.yml`
migration: multi-file and multi-root specs, Swagger 2, opt-in remote refs, the unsupported-construct
findings, and the six transform commands proven against Stainless's own worked examples.

**Architecture:** `@stainlex/openapi` keeps one entry point, `SpecLoaderService.load`, which grows into the
F1 → F5 pipeline: load each root → upgrade Swagger 2 → bundle relative and remote refs → combine roots →
apply transforms → validate → normalise. Every step records **pointer origins**, so a pointer into the
final document maps back to the user's file and line, or to the config line of the transform that wrote
it. `@stainlex/openapi` now depends on `@stainlex/config` for the transform config types, as M0's
dependency chain `diagnostics ← config ← openapi` allows.

**Tech Stack:** as the [config plan](m1a-config-plan-v1.md), plus `swagger2openapi` and `jsonpath-plus`
(both already chosen in [stack decisions v2](../stack-decisions-v2.md) S3) and `node:https` (not global
`fetch`, which cannot take an injected `ca` for the test server without a new dependency).

**Spec:** [M1 design v1](m1-design-v1.md) §3A, §6, §12; [F1](../../02-spec/f01-openapi-ingestion.md),
[F5](../../02-spec/f05-openapi-transforms.md), [F42](../../02-spec/f42-stainlex-cli.md); D24, D33, D35;
[M0 rulings](m0-rulings-v1.md) R26.

## Global Constraints

All of the [config plan's Global Constraints](m1a-config-plan-v1.md#global-constraints), plus:
- `jsonpath-plus` at the first version that fixes CVE-2024-21534 and its 2025 bypass (research below
  confirms the floor), always called with `eval: 'safe'`: configs arrive in untrusted pull requests.
- `swagger2openapi` runs with its own reference resolution off; stainlex's resolver handles refs after the
  upgrade, so the upgrade never touches the network.
- The spec hash (D24): exactly one source file → MD5 of its raw bytes (M0's `.stats.yml` value, kept by a
  regression test). Several files, local or remote → MD5 over, per file in load order, its decimal byte
  length, `\n`, then its bytes. Load order is root order, then first-reference order, depth first.
- One file reached by two spellings (`./a.yaml`, `a.yaml`, `schemas/../a.yaml`, backslashes) is one file:
  the key is its real path, lower-cased on Windows.

## Review Focus

1. **A relative `$ref` to a missing file** raises `OAS/ReferenceNotFound` at the referring `$ref`'s line,
   never exit 3. Test in Task 7.
2. **A cycle across files** (`a.yaml → b.yaml → a.yaml`) bundles once and terminates. Test in Task 7.
3. **One schema file referenced from two roots** is loaded once, and its component appears once. Test in
   Task 8.
4. **A redirect from `https:` to `http:`** under `--allow-remote-refs` is refused like any `http:` URL.
   Test in Task 10.
5. **A bracket key with `/` and `{}`** (`$.paths["/users/{id}"].get`) matches, and the provenance pointer
   is escaped (`#/paths/~1users~1{id}/get`). Test in Task 12.

---

### Task 7: Multi-file specs with per-file locations (F1 acceptance 2, 5)

**Files:**
- Create: `packages/openapi/src/services/spec-bundler.service.ts`, `origin-mapped-position-index.service.ts`
- Create: `src/interfaces/i-spec-source-file.ts`, `i-pointer-origin.ts`, `i-spec-load-request.ts`,
  `i-bundled-spec.ts`; `packages/config/src/interfaces/i-json-value.ts` (exported; openapi gains the
  `@stainlex/config` dependency here)
- Modify: `spec-loader.service.ts`, `reference-resolver.service.ts`, `input-hash.service.ts`,
  `interfaces/i-spec-document.ts`, `interfaces/i-pointer-position-index.ts`, `openapi.module.ts`
- Modify: `packages/sdk-model/src/services/sdk-model-builder.service.ts` (spec hash),
  `packages/artefacts/src/services/mock-spec-file.service.ts` (serialises `spec.bundledDocument`, not the
  root file's bytes, and not the normalised `document`, whose 3.1 `type: [T, "null"]` became `nullable`),
  `packages/core/src/services/build.service.ts`
- Test: specs beside each service; fixtures `test/fixtures/openapi/multi-file/{root.yaml,schemas/card.yaml,…}`;
  create `test/fixtures/acme/m1/` as a copy of `acme/m0` split into `openapi/root.yaml` + `openapi/schemas/*.yaml`

**Interfaces:**
```ts
export interface ISpecSourceFile { path: string; rawBytes: Uint8Array; isRemote: boolean }
export interface IPointerOrigin { pointerPrefix: string; file: string; sourcePointer: string }
export interface IPointerPositionIndex { positionOf(jsonPointer: string): ISpecLocation | null;
  configOriginOf(jsonPointer: string): IConfigLocation | null }   // second method filled by Task 12
export interface ISpecDocument { path: string; sourceFiles: readonly ISpecSourceFile[]; bundledDocument: IJsonObject;
  document: IOpenApiDocument; positions: IPointerPositionIndex; openapiVersion: '3.0' | '3.1' }  // rawBytes removed
// bundledDocument: the bundled (from Task 12, transformed) data before validation and normalisation; the mock
// spec and `spec --transformed` serve it
export type JsonValue = string | number | boolean | null | readonly JsonValue[] | IJsonObject;  // in config: i-json-value.ts
export interface IJsonObject { readonly [key: string]: JsonValue }
export interface IBundledSpec { data: IJsonObject; origins: readonly IPointerOrigin[]; sourceFiles: readonly ISpecSourceFile[] }
export interface ISpecLoadRequest { specPaths: readonly string[]; allowRemoteRefs: boolean }
// Task 12 adds: transforms: readonly ITransformConfig[]; configPositions: IKeyPositionIndex | null
// SpecLoaderService.load(request: ISpecLoadRequest, collector: DiagnosticCollector): Promise<ISpecDocument | null>
// InputHashService.hashSpecSources(files: readonly ISpecSourceFile[]): string
```
`load` becomes async here, because Task 10 fetches, so `BuildService.loadSources` awaits it.

**Bundling rule (pinned):** an external `$ref` at a schema, parameter, response, request-body, header or
example position is replaced by an internal `$ref` to `#/components/<section>/<name>`, where `<name>` is
the fragment's last segment, else the file's base name without extension; a name already holding
deep-equal content is reused; different content is `OAS/ConflictingComponent` [E] naming both
locations. An external `$ref` anywhere else (a path item) is inlined in place. Each placement adds an
`IPointerOrigin`; `positionOf` resolves the longest matching prefix, then that file's own index.

- [ ] **Step 1: Write the failing tests:**
  - `the mock spec keeps a 3.1 type: [string, "null"] as written`;
  - `f1-acceptance-2: root.yaml + schemas/card.yaml builds offline; a dangling ref on Card.properties.brand
    reports schemas/card.yaml and its line`;
  - `a ref to schemas/missing.yaml raises OAS/ReferenceNotFound at the $ref in root.yaml` (Review Focus 1);
  - `a.yaml → b.yaml → a.yaml bundles each file once and terminates` (Review Focus 2);
  - `./schemas/card.yaml and schemas/../schemas/card.yaml load one source file`;
  - `f1-acceptance-5: two loads of the multi-file fixture give the same hash and the same path order`;
  - `a single-file spec still hashes as md5 of its raw bytes` (regression for M0's `.stats.yml`).
- [ ] **Step 2:** `pnpm vitest run --project unit packages/openapi`. Expected: FAIL.
- [ ] **Step 3: Implement.** The bundler follows refs depth first with a visited set of
  `(file key, pointer)`; it never fetches (Task 10 adds remote).
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check` (the M0 e2e test keeps its single-file hash).
- [ ] **Step 5:** Commit `feat(openapi): bundle multi-file specs and keep per-file source locations`.

### Task 8: Combining several root specs (F1 acceptance 3)

**Files:**
- Create: `packages/openapi/src/services/spec-combiner.service.ts`
- Modify: `spec-loader.service.ts`; `packages/core/src/services/build.service.ts`
- Delete: `packages/core/src/exceptions/multiple-specs-not-yet-supported.exception.ts` (and its `error` code)
- Test: `spec-combiner.service.spec.ts`; fixtures `test/fixtures/openapi/multi-root/{a.yaml,b.yaml,shared.yaml}`

**Interfaces:**
- Consumes: Task 7's bundled roots and `IPointerOrigin`.
- Produces: `SpecCombinerService.combine(roots: readonly IBundledSpec[], collector: DiagnosticCollector):
  IBundledSpec`.

Pinned behaviour: paths merge in root order, operations in source order. The same `method + path` in two
roots is `OAS/DuplicateOperation` [F] naming both files. A component name with deep-equal content (after
Task 7's ref rewriting) appears once; different content is `OAS/ConflictingComponent` [E] naming both
locations, and the first root's copy is used. `info` comes from the first root; a later root whose
`servers` or top-level `security` differs raises `OAS/ConflictingComponent` [E] at that key (builder's
call, recorded as a ruling: P6 forbids keeping one silently).

- [ ] **Step 1: Write the failing tests:**
  - `f1-acceptance-3: a.yaml and b.yaml both define get /accounts: one OAS/DuplicateOperation naming both files`;
  - `identical Account in both roots appears once; a differing Card is OAS/ConflictingComponent at both locations`;
  - `shared.yaml referenced from both roots is one source file and one component` (Review Focus 3);
  - `--spec a.yaml --spec b.yaml order decides path order; reversing it reverses the order`.
- [ ] **Step 2:** Run the openapi project. Expected: FAIL.
- [ ] **Step 3: Implement**, wiring `IWorkspace.specPaths` (all of them) into `ISpecLoadRequest`.
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Update F42's `error` list (no `multipleSpecsNotYetSupported`). Commit
  `feat(openapi,core): combine several root specs with conflict diagnostics`.

### Task 9: Swagger 2 upgrade (F1 acceptance 1)

**Files:**
- Create: `packages/openapi/src/services/swagger2-upgrade.service.ts`, `swagger2-pointer-map.service.ts`
- Modify: `spec-loader.service.ts`, `spec-validation.service.ts` (version probe), `packages/openapi/package.json`
- Create: `test/fixtures/openapi/petstore-swagger2/{swagger.json,source.json,openapi3.yaml,stainless.yml}`
- Test: `swagger2-upgrade.service.spec.ts`, `packages/sdk-model/src/services/swagger2.acceptance.spec.ts`

**Interfaces:**
- Produces: `Swagger2UpgradeService.upgrade(root: IBundledSpec, collector: DiagnosticCollector): IBundledSpec`
  and `Swagger2PointerMapService.toOrigins(swagger: IJsonObject, file: string): IPointerOrigin[]`.

Pinned behaviour:
- `swagger: "2.0"` is upgraded before bundling and raises one `OAS/Swagger2Upgraded` [N]. `swaggerVersion`
  1.x, or neither key, is `OpenAPISpecFatalError` [F] (replaces M0's "Swagger 2 lands in M1" Fatal).
- Pointer origins map `#/components/schemas` → `#/definitions`, `/parameters` → `#/parameters`,
  `/responses` → `#/responses`, `/securitySchemes` → `#/securityDefinitions`, an operation's
  `requestBody/content/<type>/schema` → its `in: body` parameter's `schema`, and a response's
  `content/<type>/schema` → that response's `schema`; anything else keeps its pointer.
- The fixture is swagger-api's petstore (Apache-2.0; `source.json` records URL, commit, licence). It has
  a multipart upload, XML types and oauth2, so `stainless.yml` binds only its JSON operations, and
  `openapi3.yaml` is the same API hand-written in OpenAPI 3.0.

- [ ] **Step 1: Write the failing tests:**
  - `f1-acceptance-1: the petstore Swagger 2 and its OpenAPI 3.0 twin build deep-equal SDK models (specHash
    aside) and the Swagger run has exactly one OAS/Swagger2Upgraded`;
  - `upgrading twice gives byte-identical JSON`;
  - `a diagnostic on #/components/schemas/Pet points at #/definitions/Pet's line in swagger.json`;
  - `swaggerVersion 1.2 is OpenAPISpecFatalError`.
- [ ] **Step 2:** Run the openapi and sdk-model projects. Expected: FAIL.
- [ ] **Step 3: Implement.** `pnpm add swagger2openapi --filter @stainlex/openapi` (stop if the trust
  policy asks for an exemption); call `convertObj` with `patch: true`, `warnOnly: false`, `resolve: false`.
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Commit `feat(openapi): upgrade Swagger 2.0 in-process with mapped source locations`.

### Task 10: Remote refs behind `--allow-remote-refs` (F1 acceptance 4, D35, R26)

**Files:**
- Create: `packages/openapi/src/ports/remote-document-fetcher.port.ts`,
  `src/services/node.remote-document-fetcher.ts`, `src/constants/remote-reference-limits.constant.ts`,
  `src/interfaces/i-remote-document.ts`, `src/exceptions/remote-fetch-failed.exception.ts`
- Modify: `spec-bundler.service.ts`, `reference-resolver.service.ts`, `openapi.module.ts`,
  `tools/check-file-placement.mjs` and [code conventions §1](../conventions/code-conventions-v1.md) (a
  `*.remote-document-fetcher.ts` row in `services/`)
- Test: `spec-bundler.service.spec.ts` (fake fetcher), `node.remote-document-fetcher.spec.ts` (a local
  `node:https` server with a self-signed certificate, trusted through the `ca` injected into the fetcher)

**Interfaces:**
```ts
export interface IRemoteDocument { url: string; rawBytes: Uint8Array }
export interface IRemoteDocumentFetcher { fetch(url: string): Promise<IRemoteDocument> }  // throws RemoteFetchFailedException
export const remoteReferenceLimits = { maxBytes: 10_485_760, timeoutMs: 30_000, maxRedirects: 5 };
```
Pinned behaviour:
- Without `allowRemoteRefs`, an `http(s):` `$ref` is `Schema/ExternalReference` [E] at the `$ref`, and the
  fetcher is never called (replaces R26's `OAS/ReferenceNotFound`).
- With it: only `https:`, checked again on every redirect hop; the body is counted while streaming and
  aborted past `maxBytes` (`Content-Length` is not trusted); the whole fetch is cut at `timeoutMs`; the
  bytes must parse as YAML or JSON. Each failure is `Schema/ExternalReference` [E] naming the URL and the
  reason. `RemoteFetchFailedException` is internal to the bundler and never escapes it.
- Each URL (fragment removed) is fetched once per run; no cache survives the run. Under `lint --watch`
  every rebuild is a run, so a changed remote document is seen.
- A relative `$ref` inside a remote document resolves against that document's URL, never the local disk.
- The remote document is an `ISpecSourceFile` with `isRemote: true` in load order, so its bytes change the
  spec hash; its locations carry the URL as `file`.

- [ ] **Step 1: Write the failing tests:**
  - `f1-acceptance-4: a ref to https://example.com/x.yaml without the flag raises Schema/ExternalReference
    and the fetcher is called zero times`;
  - `with the flag, two refs to one URL fetch once and the spec hash changes when the body changes`;
  - `an https URL redirecting to http is refused` (Review Focus 4); `http://… is refused before any fetch`;
  - `a body over maxBytes with a lying Content-Length is refused`; `a stalled server is cut at the timeout`
    (fake timers);
  - `./b.yaml inside https://example.com/a.yaml resolves to https://example.com/b.yaml`.
- [ ] **Step 2:** Run the openapi project. Expected: FAIL.
- [ ] **Step 3: Implement** `NodeRemoteDocumentFetcher(ca: string | null)` on `node:https` `get`: follow
  redirects by hand (each hop re-checked), count body bytes while streaming, destroy the request on timeout.
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** In [F42](../../02-spec/f42-stainlex-cli.md) "Offline" add `--allow-remote-refs` as the one
  exception (D35, §9); in [F1](../../02-spec/f01-openapi-ingestion.md) name the flag. Commit
  `feat(openapi): fetch remote refs over HTTPS only behind --allow-remote-refs`.

### Task 11: Unsupported constructs and the F1 wiki fixes

**Files:**
- Modify: `packages/openapi/src/services/spec-validation.service.ts` (or create
  `spec-construct-report.service.ts` if the file would pass 300 lines)
- Modify: [F1](../../02-spec/f01-openapi-ingestion.md), [F4](../../02-spec/f04-diagnostics.md) (one row note),
  [index](../../02-spec/index.md)
- Test: `spec-validation.service.spec.ts`; fixture `test/fixtures/openapi/unsupported-constructs.yaml`

**Interfaces:**
- Produces: `reportUnsupportedConstructs(document: IOpenApiDocument, positions: IPointerPositionIndex,
  collector: DiagnosticCollector): void`, run after transforms (Task 12 inserts it after the transform step).

Pinned behaviour: every schema node, in components and inline, is visited once (cycles by `$ref` are
not followed). `additionalProperties: {}` (an empty object, not `true`) raises
`Unsupported/EmptyAdditionalProperties` [W]; any `propertyNames` raises `Unsupported/PropertyNames` [W].
Both carry the node's location, mapped through the pointer origins.

- [ ] **Step 1: Write the failing tests:**
  - `additionalProperties: {} raises Unsupported/EmptyAdditionalProperties at its line; true raises nothing`;
  - `propertyNames inside an inline response schema in schemas/card.yaml reports that file`.
- [ ] **Step 2:** Run it. Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5: Wiki (§9).** In F1: use the D25 codes for the two constructs (drop "UNCONFIRMED … under
  `Schema`"); `NoHTTPMethodFound` means "no endpoints are configured" (raised by the SDK model, model plan
  task 18), and a spec with no operations is not by itself Fatal; the hash is MD5 per D24, not
  UNCONFIRMED; set `status: built` here and in the spec index once Tasks 7–11 pass. Commit
  `feat(openapi): report unsupported schema constructs and close F1`.

### Task 12: The transform engine (F5 acceptance 1–4)

**Files:**
- Create: `packages/config/src/interfaces/i-openapi-config.ts`, `i-transform-config.ts`,
  `i-transform-args-config.ts`, `i-matches-schema-target-config.ts`
- Create: `packages/openapi/src/services/spec-transform.service.ts`, `transform-command.service.ts`,
  `transform-target.service.ts`; `src/enums/transform-failure-kind.enum.ts`; `src/interfaces/i-transform-outcome.ts`
- Modify: config `i-stainless-config.ts` (`openapi?: IOpenApiConfig`), `honoured-keys.constant.ts`;
  openapi `spec-loader.service.ts`, `origin-mapped-position-index.service.ts`, `package.json`;
  `packages/sdk-model` diagnostics that locate a spec node (fill `location.config` from `configOriginOf`)
- Test: specs beside the three services; `packages/sdk-model/src/services/transform.acceptance.spec.ts`

**Interfaces:**
```ts
export interface ITransformConfig { readonly command?: string; readonly reason?: string; readonly args?: ITransformArgsConfig }
export enum TransformFailureKind { noMatch = 'noMatch', propertyExists = 'propertyExists', notObject = 'notObject',
  cannotCreateIndex = 'cannotCreateIndex', rootNotUpdatable = 'rootNotUpdatable', notSingleMatch = 'notSingleMatch' }
// SpecTransformService.apply(spec: IBundledSpec, context: ITransformContext, collector: DiagnosticCollector): IBundledSpec
export interface ITransformContext { transforms: readonly ITransformConfig[]; configPositions: IKeyPositionIndex | null }
// ISpecLoadRequest gains: transforms: readonly ITransformConfig[]; configPositions: IKeyPositionIndex | null
// TransformTargetService.resolvePointers(document: IJsonObject, target: ITransformArgsConfig['target']): string[]
```
Pinned behaviour (F5's table): the six commands with their arguments; every value `structuredClone`d;
entries in order, each on the previous result. A failure is `Transform/Failed` [E] naming the entry index,
its `reason`, the failure kind and, for `propertyExists`, the suggestion `merge`; it stops the transform
stage, and later stages see the document as it stood before that entry. An entry that leaves the document
deep-equal is `Transform/Useless` [N]. An entry without `command` is `Transform/MissingCommand` [E] and
skipped; it suggests a command only when exactly one fits its arguments (`remove` for `target` alone or
with `keys`; none for the shared `update`/`append`/`merge` and `copy`/`move` shapes). Removal of several
array items runs in descending index order. Every node an entry writes gets a config origin at the entry's
key path (`openapi.transforms[<i>]`), returned by `configOriginOf`. Transforms run before validation, so
a transform can repair a spec; Task 11's report runs after them.

- [ ] **Step 1: Write the failing tests:**
  - `f5-acceptance-1: remove $.components.schemas.Account.properties.internal drops it from the Account model`;
  - `f5-acceptance-2: update with template true and value "Acme {{value}}" rewrites every matched description`;
  - `f5-acceptance-3: append adding an existing property is Transform/Failed at the entry's line suggesting merge`;
  - `f5-acceptance-4: a remove whose target no longer exists is Transform/Useless, not an error`;
  - `$.paths["/users/{id}"].get matches and its origin pointer is #/paths/~1users~1{id}/get` (Review Focus 5);
  - `[?(@.in == "query")] selects only query parameters`; `a filter calling a function is refused by safe eval`;
  - `matches_schema selects every deep-equal schema except the ignore path`;
  - `an entry with only target and keys is Transform/MissingCommand suggesting remove`.
- [ ] **Step 2:** Run the openapi and sdk-model projects. Expected: FAIL.
- [ ] **Step 3: Implement.** `pnpm add jsonpath-plus --filter @stainlex/openapi` at the confirmed floor;
  `JSONPath({ path, json, resultType: 'pointer', eval: 'safe' })`.
- [ ] **Step 4:** Re-run; expected PASS. `pnpm check`.
- [ ] **Step 5:** Commit `feat(openapi,config): apply openapi.transforms with provenance and loud failures`.

### Task 13: Stainless's worked transform examples (F5 acceptance 5, D33)

**Files:**
- Create: `test/fixtures/transforms/s12/<nn>-<slug>/{input.yaml,transforms.yml,expected.yaml,source.json}`
- Create: `packages/openapi/src/services/s12-examples.acceptance.spec.ts`

**Recovery procedure (implementer):** open the archive.org captures of
`https://www.stainless.com/docs/openapi/transforms/reference/` (and `/docs/openapi/transforms/`) from
2026-01 to 2026-05-18; for each worked example record the capture URL and section; rebuild its input,
transform and expected result as a fixture in our own words and names (paraphrase, never copy prose).
`source.json` is `{ "archiveUrl", "retrieved", "section", "expectedDiagnostics": [codes] }`. If no capture
holds an example for a command, add one built from F5's table for that command, marked
`"source": "F5 table"`, and the ledger records which examples are rebuilt rather than recovered.

- [ ] **Step 1: Write the failing test:** one `it` per fixture directory —
  `f5-acceptance-5: <slug> produces the documented result` (transformed document deep-equals
  `expected.yaml`; diagnostic codes equal `expectedDiagnostics`, in order).
- [ ] **Step 2:** Run it. Expected: FAIL (no fixtures).
- [ ] **Step 3:** Recover the examples and add the fixtures.
- [ ] **Step 4:** Re-run; expected PASS. Any example that fails is a Task 12 defect, fixed here.
  `pnpm check`.
- [ ] **Step 5:** Set F5 `status: built` here and in the spec index. Commit
  `test(openapi): rebuild Stainless's worked transform examples as fixtures (F5 acceptance 5)`.

---

**Next:** [M1a model plan](m1a-model-plan-v1.md), tasks 14–24 (F8, F7, F6, the CLI commands, no silent
gaps, and the `ISdkModel` review). `stainlex spec --transformed` is model plan task 21.

## Names to confirm

| Kind | Proposed | For |
|---|---|---|
| Code | `SpecBundlerService`, `OriginMappedPositionIndexService`, `IPointerOrigin`, `ISpecSourceFile`, `ISpecLoadRequest`, `IBundledSpec`, `InputHashService.hashSpecSources` | Task 7 |
| Code | `IPointerPositionIndex.configOriginOf` | Task 7, filled in Task 12 |
| Code | `SpecCombinerService` | Task 8 |
| Code | `Swagger2UpgradeService`, `Swagger2PointerMapService` | Task 9 |
| Port and adapter | `IRemoteDocumentFetcher` (`remote-document-fetcher.port.ts`), `NodeRemoteDocumentFetcher` (`node.remote-document-fetcher.ts`), placement suffix `.remote-document-fetcher.ts` | Task 10 |
| Constants | `remoteReferenceLimits` = 10 MiB, 30 s, 5 redirects (builder's call) | Task 10 |
| Exception | `RemoteFetchFailedException` (internal to the bundler) | Task 10 |
| Code | `SpecTransformService`, `TransformCommandService`, `TransformTargetService`, `TransformFailureKind`, `ITransformConfig`, `IOpenApiConfig`, `JsonValue`, `IJsonObject` | Task 12 |
| Ruling | differing `servers`/`security` across roots raise `OAS/ConflictingComponent` | Task 8 |

No new diagnostic code: every finding here uses a code already in F4's table or the Stainless catalogue.

## Research tasks under D38

| Item | Where to look | Fallback |
|---|---|---|
| S12 worked examples (D33) | archive.org `stainless.com/docs/openapi/transforms/reference/`, `/docs/openapi/transforms/` | one example per command rebuilt from F5's table, labelled |
| Whether Stainless inferred a missing `command` | same captures; config reference capture | Error, suggest only when unambiguous (F5) |
| `jsonpath-plus` version floor for CVE-2024-21534 and its 2025 bypass | GitHub advisories for `JSONPath-Plus` | newest release older than seven days, `eval: 'safe'` |
| How Stainless combined component name clashes in one bundled file | archive.org `/docs/openapi/multiple/`; Redocly `bundle` docs | `OAS/ConflictingComponent` |
| Whether `swagger2openapi`'s upgrade matches the Action's `prepare/swagger` output | `stainless-api/upload-openapi-spec-action` source at a 2026 tag | swagger2openapi defaults with `patch: true` |

## Self-review

- **Spec coverage.** F1 must-dos: 3.0/3.1 (M0), Swagger 2 (T9), combining (T8), local and remote refs (T7,
  T10), cycles (T7), locations through upgrade, combine and bundling (T7–T9), order and duplicate keys
  (M0, T7), the Fatal/Error codes (M0, T11 text), unsupported constructs (T11), hash (T7). Acceptance 1–5:
  T9, T7, T8, T10, T7. F5: commands, JSONPath, `matches_schema`, failures, `Useless`, provenance,
  determinism (T12), acceptance 5 (T13), `spec --transformed` (model plan task 21). R26 (T10). Design §12
  remote-ref rules (T10). §9: F42 network (T10); F1 codes, `NoHTTPMethodFound`, hash (T11).
- **Type consistency.** `ISpecLoadRequest.allowRemoteRefs` reads the config plan's
  `IBuildRequest.allowRemoteRefs`; `ITransformConfig` is declared in config and added to
  `ISpecLoadRequest` in the same task (Task 12); `ISpecDocument.sourceFiles` replaces `rawBytes` everywhere (sdk-model hash, artefacts
  mock spec) in Task 7.
