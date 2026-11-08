---
title: M2c TypeScript plan tasks (v1) — tasks 111–120
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2c
---

# M2c TypeScript plan tasks (v1): tasks 111–120

These are task bodies 111–120 of the [M2c TypeScript plan v1](m2c-typescript-plan-v1.md): lane 3 (method
shapes and the refused kinds) and lane 4 (client and runtime). The path shorthand and the per-task steps
are as on [part 1](m2c-typescript-plan-tasks-v1.md).

---

## Lane 3: method shapes and the refused kinds (F21)

Each of tasks 111–113 frees Cloudflare methods. After each, run the cheap Cloudflare lint check of the
[M2a foundation plan](m2a-foundation-plan-v1.md#global-constraints) and put the before and after counts of
its kind in the commit body.

### Task 111: A whole non-object body beside other params (Gate M2-Q30; Review Focus 2)

**Files.** TS `services/method-shape.service.ts` (`listLocalNameShapes` stops refusing the `body`
collision of a whole body), `services/resource-method.service.ts` (the destructuring and the call),
`services/type-declaration.service.ts` or its task 109 split (`buildParamsDeclaration` for the union
form); spec `parameters-and-envelopes.acceptance.spec.ts` (or a new `whole-body.acceptance.spec.ts`).
Sdk-model: none, if `IMethodModel.bodyParameterName` and the body's `TypeReference` carry what is needed;
otherwise name the field in the task's commit.

**Pinned** (CF-M2c rows of task 100):
- **Array or scalar body beside params.** The params type holds the other fields, then `body: <type>`
  with the prefix `Body param`. The method destructures `const { account_id, body } = params;` and sends
  `{ body, ...options }` (the field holds the whole body).
- **`oneOf` / `anyOf` body beside params.** `export type <Params> = <Params>.<Variant> | …`, and in
  `export declare namespace <Params>` one interface per variant: the variant's required fields, then the
  other params' fields with their location prefix, then its optional fields, as CF orders them. The method
  destructures the other fields and sends `...body`.
- **`allOf` and `object` bodies** follow a form task 100 found; a class it did not find stays refused as
  `unsafeLocalName`, re-owned `F21 (phase 2)` with an UNCONFIRMED note.
- The test value of such a method fills the field `body` (array) or the first exclusive variant (union),
  by the existing test-value rules.

- [ ] **Step 1: Write the failing tests:** `an array body beside account_id writes body: Array<Item>` and
  `sends the array as the body` (stub server, Review Focus 2); `a oneOf body beside account_id writes a
  union of per-variant params interfaces`; `the chosen variant is sent without account_id`; `the Cloudflare
  lint has no unsafeLocalName 'body' finding of a written class`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): write a whole non-object body beside other params as Cloudflare does`.

### Task 112: Duplicate params fields (Gate TS-3; Review Focus 3)

**Files.** TS `services/method-shape.service.ts` (`listDuplicateFieldShapes` refuses only a duplicate TS-3
cannot name, such as two fields in one location), `services/resource-method.service.ts`,
`services/type-declaration.service.ts`; sdk-model none (the field's `location` and `wireName` suffice).

**Pinned.** A clash between a query parameter and a body field is named `query_<name>` and `body_<name>`
(each the snake_case wire name with the prefix; the local is its camelCase). The call sends
`query: { <name>: query_<name> }`, and the body as `{ ...body, <name>: body_<name> }` with `body_<name>`
removed. A path or header clash, or two fields in one location, stays refused (`duplicateParamsField`,
`F21 (phase 2)`).

- [ ] **Step 1: Write the failing tests:** `query devices and body devices write query_devices and
  body_devices`; `the request has ?devices=true and a body {"devices": false}` (stub server); `two body
  fields of one name are still refused`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): name a query and body field of one name as Cloudflare does`.

### Task 113: Extra properties beside an `allOf` part no object can merge (CF `tag_category`)

**Files.** TS `services/index-signature.service.ts` (the `indexSignatureConflict` listing),
`services/composed-type.service.ts`; spec `index-signatures.acceptance.spec.ts`.

**Pinned.** The written form is the one task 100 records for CF's `tag_category` types (the 6 pruned
methods). If task 100 found it, it is written and the six methods build; if not, the kind is re-owned to
`F21 (phase 2)` in task 116 and the benchmark report names the six.

- [ ] **Step 1: Write the failing tests** for the recorded form: `the tag_category detail response writes
  <the recorded type>`; `a lone part with no extra properties is unchanged`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): write extra properties beside an unmergeable allOf part`.

### Task 114: Parameter descriptions (pending §2, F21)

**Files.** Sdk-model `interfaces/i-parameter-model.ts` (`description: string | null`, from the Parameter
Object's `description`, else its schema's) and `services/method-parameter.service.ts`; TS
`services/type-declaration.service.ts` (`toParamsProperties` passes it), spec
`parameter-locations.acceptance.spec.ts`. A body field's description already reaches `IPropertyModel`.

**Pinned.** In a params type that mixes locations, a field's doc comment is `<Location> param: <description>`;
with no description it is the bare `<Location> param`, no colon (CF-M2c row). This changes today's
`Path param:` bare form. In a single-location params type, the description alone.

- [ ] **Step 1: Write the failing tests:** `a mixed params field reads Path param: Unique identifier`;
  `with no description it reads Path param`; `a query-only params field carries its description alone`.
- [ ] **Steps 2–5.** Update e2e snapshots in the commit. Commit `feat(sdk-model,target-typescript): carry parameter descriptions into params types`.

### Task 115: A parameter's own `deprecated`, in the model (F6; design §4.4 step 4)

**Files.** Sdk-model `services/method-parameter.service.ts` sets `IParameterModel.deprecation` from a
Parameter Object's `deprecated: true` or its schema's (the message from `x-stainless-deprecation-message`
when present). TS: none. The TypeScript form stays UNCONFIRMED (pending §2), so the writer ignores the
field, and that is stated on [F6](../../02-spec/f06-resources-and-methods.md) in a dated status note.

- [ ] **Step 1: Write the failing tests:** `a deprecated query parameter has a deprecation`; `its message
  comes from x-stainless-deprecation-message`; `the generated params type is unchanged`.
- [ ] **Steps 2–5.** Commit `feat(sdk-model): read a parameter's own deprecated flag`.

### Task 116: Re-owned kinds; `emptyUnion`; `namingOverride` (Gate TS-4, TS-10)

**Files.** TS `constants/unwritable-shape-owners.constant.ts` and its spec; `services/type-shape.service.ts`
and `services/member-exclusion.service.ts` (`emptyUnion`); `services/naming-override-shape.service.ts`
(owner text only, unless task 100 found a source). Wiki: dated notes on
[F21](../../02-spec/f21-typescript.md) and [F7](../../02-spec/f07-models-and-naming.md) listing each
re-owned kind and why.

**Pinned.**
- Every kind TS-4 lists names `F21 (phase 2)`. `namingOverride` names `F7 (phase 2)` unless task 100
  recorded a form; then that form is written here.
- `emptyUnion`: the holder is omitted from the written model by `MemberExclusionService`, as an excluded
  member is, and the kind is deleted.
- The owners spec gains `no owner names (M2) after M2c`.

- [ ] **Step 1: Write the failing tests:** `no owner names (M2)`; `a property whose union loses every
  variant to typescript is absent from the interface`.
- [ ] **Steps 2–5.** Commit `refactor(target-typescript): re-own the unsourced F21 kinds and omit empty unions`.

---

## Lane 4: client and runtime (F21)

### Task 117: The browser guard (F21 acceptance 6; Gate M2-Q26, TS-9; Review Focus 4)

**Interfaces.** Produces `IClientModel.browser: IBrowserModel { state, message, headers }`, read by task
132's browser section.

**Files.**
- Runtime `client-base.ts` (client task 22): the `browserGuard` block slot in the constructor, after the
  option destructuring; `dangerouslyAllowBrowser` in `ClientOptions` when the state is
  `dangerous_allow`; runtime `internal/detect-platform.ts` (client task 32) exports `isRunningInBrowser`.
- TS `enums/client-base-slot.enum.ts` (`browserGuard`) and a slot writer: `ClientClassService` gains the
  fill (it already writes the constructor's other blocks, client CP1).
- Wiki: a dated line on the [appendix](m2-design-appendix-v1.md) §E amendment: `browserGuard` joins
  `ClientBaseSlot` here, the last of appendix §E's 14 (the M2a client plan's slot table is not edited).
- Sdk-model `interfaces/i-client-model.ts`: `browser: IBrowserModel { state, message, headers }`, from
  `targets.typescript.options.browser`; honoured keys `…browser`, `.state`, `.message`, `.headers`.
- Harness: `IScenarioClient.browserLike` (format extension, extends harness tasks 10 and 14) and its row in
  the [format-extensions table](m2a-harness-plan-v1.md#format-extensions-made-by-later-tasks).
- Fixture `conformance/fixtures/browser/` (`browser.state: disallow`, a custom `message`); scenarios
  `scenarios/client/f21-acceptance-6.yml` and `f21-browser-dangerous-allow.yml`.
- Parity: `test/parity/anthropic-0.85.0/stainless.yml` and `compile.stainless.yml` state
  `options.browser.state: dangerous_allow` (M2-Q26), logged in `derivation-log.md`.

**Pinned.**
- `disallow` (the default): construction throws `<Client>Error` with `message`, or a stainlex default text
  (UNCONFIRMED) naming the risk, when browser-like. `dangerous_allow`: throws unless
  `dangerouslyAllowBrowser: true`. `allow`: no check and no option.
- `headers` are sent only when browser-like, in the platform group (TS-9).
- Not AN's `anthropic-dangerous-direct-browser-access` header (client plan constraints).

- [ ] **Step 1: Write the failing tests:** `f21-acceptance-6: a browser-like disallow client throws the
  configured message` (scenario, outcome kind `client`, `message` matcher); `a dangerous_allow client
  with dangerouslyAllowBrowser true sends its request`; `a Node client never throws`; `the browserGuard
  slot is filled exactly once` (slot-table spec).
- [ ] **Steps 2–5.** Commit `feat(target-typescript): guard browser use as options.browser configures`.

### Task 118: Root exports: the client namespace (pending §2, ruling T31-c)

**Files.** TS `services/client-file.service.ts` (`buildIndexFile` exports `Base<Client>`; the client file
gains, after `class <Client>`, one `<Client>.<Resource> = <Resource>;` per top-level resource and
`export declare namespace <Client> { … }` with `RequestOptions`, the page classes and their params and
response types, and per resource its class and every exported type, as AN `client.ts:1079-1321`);
`services/resource-index-file.service.ts` if the names come from there. Spec `resource-tree.acceptance.spec.ts`.

**Pinned.** The namespace lists exactly what each resource's `index.ts` exports, in the same order; a
type a resource does not export is never named. `<Client>.toFile` and `Uploadable` are M2b's (CP1).

- [ ] **Step 1: Write the failing tests:** `Acme.Accounts is the Accounts class`; `Acme.Account is a type
  usable as Acme.Account`; `src/index.ts exports BaseAcme`; `a compile check: const x: Acme.Account = …`.
- [ ] **Steps 2–5.** Commit `feat(target-typescript): export resources and their types through the client namespace`.

### Task 119: `open`, `ping` and `close` type-level tests (pending §2, F21 row 44)

**Files.** TS `services/request-placement.acceptance.spec.ts`, which asserts the `items.open`, `.ping` and
`.close` methods (M1b task 40) by their written text only (`:535-541`). It gains a type-level check through
`typescript-compile.spec-support.ts`: a consumer file calling each method compiles, and one passing a wrong
body does not.

- [ ] **Step 1: Write the failing tests:** `client.items.ping() compiles and is APIPromise<void>`;
  `client.items.open(42) does not compile`; `client.items.close({ … }) compiles with its params`.
- [ ] **Steps 2–5.** Commit `test(target-typescript): type-check the open, ping and close methods`.

### Task 120: The runtime matrix on the dual build (F21 acceptance 1; D72; Gate TS-13)

M2b task 84 built the runner (`stainlex conformance --runtime`, `IDriverRunRequest.executable`, MB-15) and
recorded Node 22 and Bun on the CommonJS-only build. This task re-runs it on task 105's dual output; it
builds no runner.

**Files.**
- E2E: `f21-acceptance-1` in `test/e2e/m2-typescript-target.e2e.spec.ts`: for each runtime M2b's runner
  finds on `PATH`, the suite runs and its result is recorded; a runtime not found is recorded as a gap,
  never a failure (MB-15 records, D64 gates Node 24 only).
- Core, only if needed: the driver's compile step offers the ESM build to a runtime that needs it (Deno),
  through M2b's `IDriverRunRequest`; no new option.
- Wiki: [F21](../../02-spec/f21-typescript.md) dated note: per runtime, scenarios passed and failed with
  causes; the gaps (Node 18, Deno unless present, any runtime absent) held until M3's Linux CI (D72).

**Pinned.** Nothing is installed or fetched by this task (TS-13). A failure on Node 22 or Bun is
recorded with its cause and routed by the controller; it does not block M2 (D64).

- [ ] **Step 1: Write the failing test:** `f21-acceptance-1 records a result for every runtime found and a
  gap for each one missing`.
- [ ] **Steps 2–4.** Run the matrix; record the counts per runtime.
- [ ] **Step 5:** Commit `test(e2e): record the runtime matrix on the dual ESM/CJS build`.
