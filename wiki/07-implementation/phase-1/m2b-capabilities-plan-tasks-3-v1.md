---
title: M2b capabilities plan tasks, part 3 (v1) — tasks 75–88
version: 1
status: draft — approved by controller under the user's overnight delegation (2026-11-06)
milestone: M2b
---

# M2b capabilities plan tasks (v1): tasks 75–88

These continue [part 2](m2b-capabilities-plan-tasks-2-v1.md) of the
[M2b capabilities plan](m2b-capabilities-plan-v1.md), with the same conventions and steps. Lane W is F14
WebSockets (75–78), lane K is F17 (79–81), lane F is F20 (82–85); 86–88 close M2b. The names to confirm
are at the end.

---

## Lane W: F14 WebSockets (D63)

### Task 75: WebSocket model and checks (Gate M2-Q24; MB-6, MB-7, MB-13)

**Files:** sdk-model `interfaces/i-web-socket-method-model.ts`, `i-resource-model.ts`
(`webSocketMethod: IWebSocketMethodModel | null`), a new `services/web-socket-method.service.ts`;
`resource-mapping.service.ts` (one dispatch line, replacing the `websocket` half of the refusal);
`sdk-model.module.ts`; config `honoured-keys.constant.ts`.

**Interfaces.**
```
IWebSocketMethodModel { name: string; path: string; clientEvent, serverEvent: TypeReference;
                        clientDiscriminator, serverDiscriminator: string; query: TypeReference | null;
                        description, summary: string | null; excludedTargets: readonly string[]; configPointer: string }
IClientModel += requiresWebSocketDependencies: boolean
```

**Pinned.**
- `client_event_schema_uri`, `server_event_schema_uri` and `query_params_schema_uri` resolve as
  `openapi_uri` does (an unknown one is `Reference/NotFound`, Error).
- Checks (catalogue): `WebSocket/EventSchemaIsNotAUnion` (Error), `…IsNotADiscriminatedUnion` (Error),
  `…EventMissingDiscriminator` (Warning, a variant without the property),
  `…EventDiscriminatorNotAnEnum` (Warning, a variant whose property is not a one-value enum or const),
  `WebSocket/MultipleMethodsOnResource` (Error, the second is left out),
  `WebSocket/DependenciesRequiredButNoEndpoints` (Warning, MB-6). An Error leaves the method out.
- MB-13: `description`, `summary` honoured here; MB-7: `event_name_separator` stays unhonoured.

**Tests:** one per check; `a valid method gives client and server unions with discriminator type`;
`require_websocket_dependencies without a websocket method warns`; `a second websocket method on one
resource is refused`.

- [ ] Steps 1–5. Commit `feat(sdk-model,config): model websocket methods and their checks`.

### Task 76: WebSocket runtime (Gate M2-Q24; MB-8)

**Files** (runtime, each with a spec): `core/websocket.ts` (`WebSocketConnection<ClientEvent,
ServerEvent>`: queue, reconnect, handlers or iteration), `internal/ws/node-socket.ts` (opens a `ws`
socket), `internal/ws/browser-socket.ts` (global `WebSocket`), `internal/ws/close-codes.ts`. These ship
only in an SDK with a websocket method (task 77).

**Pinned** (MB-8 and WS-M2b rows; F14 WebSocket contract).
- The URL is `client.buildURL(path, query)` with `http` → `ws`, `https` → `wss`; Node headers are the
  client's auth and default headers; query auth goes through `authQuery`.
- `send` queues while not open, flushing in order after open or reconnect; past 1 MB of queued UTF-8 it
  throws `<Client>Error`.
- `on(type, handler)` and async iteration are exclusive: the second style throws `<Client>Error`.
- A close with a reconnect code (1001, 1005, 1006, 1011, 1012, 1013, 1015) reconnects only when
  `reconnect` was given; its result `false` stops, `true` reuses query and headers, an object overrides
  them. Delays follow F12's formula with MB-8's bounds; past `maxRetries` the connection closes with the
  last code.
- `close(code?, reason?)` never reconnects.

**Tests** (a fake socket): `1006 without a handler closes; with one it reconnects once`; `1000 never
reconnects`; `a send during reconnect is delivered after open`; `1 MB + 1 byte queued throws`; `handlers
then iteration throws`; `the handler can override the query`; `delays fall in F12's bands`.

- [ ] Steps 1–5. Commit `feat(target-typescript): add the reconnecting WebSocket connection`.

### Task 77: WebSocket writer and the conditional `ws` peer (MB-6, MB-8)

**Files:** TS a new `services/web-socket-file.service.ts` (writes `resources/<resource>/ws.ts` and
`websocket.ts` with the event types), `typescript.writer.ts` (includes them), `runtime-files.service.ts`
(ships the WebSocket runtime only when needed), `typescript.conformance-driver.ts` (a `webSocket` name-map
entry with `webSocketEntry`, task 66); artefacts `typescript-package-files.service.ts` (`ws` as a peer,
optional unless MB-6; `ws` and `@types/ws` as SDK devDependencies) and its constant.

**Pinned.** The browser class is written only for unauthenticated, query or `Sec-WebSocket-Protocol` auth
(F14 contract 4); otherwise only `ws.ts`. The root `index.ts` exports neither (Review Focus 4). No
`Unsupported/WebSocketMethod` is raised for TypeScript.

**Tests:** `realtime gets ws.ts with class RealtimeWS`; `a bearer-auth API gets no websocket.ts`; `an SDK
without websocket methods has no ws in package.json and ships no internal/ws/`; `with
require_websocket_dependencies ws is a non-optional peer`; `the root index never imports ws`; `the fixture
compiles with @types/ws resolved from @stainlex/conformance`.

- [ ] Steps 1–5. Commit `feat(target-typescript,artefacts): write WebSocket classes and the conditional ws peer`.

### Task 78: WebSocket fixture and scenarios (Gate M2-Q24)

**Files:** `conformance/fixtures/websocket/` (resource `realtime`, method `connect: { type: websocket, path:
/realtime, client_event_schema_uri, server_event_schema_uri }`, events discriminated by `type`, an API key
in the query); `conformance/scenarios/streaming/f14-acceptance-5.yml`, `f14-websocket-exchange.yml`,
`f14-websocket-no-reconnect-1000.yml`; F14 status note (WebSockets).

**`f14-acceptance-5`** (two calls; route `GET /realtime` scripted three times):
- Call 1, no handler: server `send {type: hello}`, `terminate` → result `{received: [{type: hello}],
  closeCode: 1006, reconnects: 0}`; one handshake.
- Call 2, `reconnect: continue`: connection 1 `send hello`, `terminate`; client `receive 1`, `waitMs 50`,
  `send {type: m1}` (during the reconnect delay, ≥ 375 ms), `receive 1`, `close 1000`; connection 2
  `receive 1`, `send {type: ack}` → result `{received: [hello, ack], closeCode: 1000, reconnects: 1}`;
  connection 2's `webSocketMessages` equal `[{type: m1}]` (Review Focus 5).

- [ ] Steps 1–5 as task 70. Commit `test(conformance): prove WebSocket reconnection and queued sends`.

---

## Lane K: F17 webhooks

### Task 79: Webhook-unwrap model and checks (Gate M2-Q25; MB-13)

**Files:** sdk-model `enums/webhook-key-encoding.enum.ts`, `interfaces/i-webhook-unwrap-method-model.ts`,
`interfaces/i-webhook-key-model.ts`, `i-resource-model.ts` (`webhookUnwrapMethods`), a new
`services/webhook-unwrap-method.service.ts`; `resource-mapping.service.ts` (one dispatch line);
`sdk-model.module.ts`; config `honoured-keys.constant.ts`.

**Interfaces.**
```
IWebhookUnwrapMethodModel { name: string; event: TypeReference; discriminator: string | null; key: IWebhookKeyModel | null;
                            description, summary: string | null; deprecation: IDeprecationModel | null;
                            excludedTargets: readonly string[]; configPointer: string }
IWebhookKeyModel { optionName: string; encoding: WebhookKeyEncoding }      WebhookKeyEncoding { base64, utf8 }
```

**Pinned.**
- Events come from the 3.1 top-level `webhooks` (kept by ingest). `event_types` maps names to webhook
  operations; empty means every operation, named by its key. The event type is the union of each
  operation's `application/json` request body schema, discriminated by `discriminator` (a name, or an
  OpenAPI discriminator object's `propertyName`).
- Checks: no `webhooks` → `Webhook/OASWebhooksMissing` (Error), the method is left out; a missing named
  operation → `Webhook/OperationNotFound` (Error); a non-JSON body → `Webhook/UnsupportedContentType`
  (Error). A `webhook_key_opt` naming no client option → `ClientOpt/NotFound` (Warning) and no key.
- `webhook_key_opt` as a string is `{ name, encoding: base64 }`; `null` or absent is `key: null` (the
  unverified form).

**Tests:** one per check; `event_types {card.created: cardCreated}` gives a one-variant union; `empty
event_types takes every webhook`; `webhook_key_opt {name: webhook_secret, encoding: utf-8}`; `null gives
key null`.

- [ ] Steps 1–5. Commit `feat(sdk-model,config): model webhook unwrap methods`.

### Task 80: Webhook runtime and writer, the conditional `standardwebhooks` dependency (Gate M2-Q25; MB-12, MB-16)

**Files:** TS a new `services/webhook-method.service.ts` (writes the methods into the resource class),
`resource-file.service.ts` (imports), `typescript.conformance-driver.ts` (a `webhookUnwrap` entry:
positional `body`, params `headers` and `key`, `hasRequestOptionsArgument: false`); artefacts
`typescript-package-files.service.ts`
(`standardwebhooks` in `dependencies` at task 60's version, only with a verified method; F21). A writer
spec runs the vendored vectors.

**Pinned** (LI-M2b rows; MB-12).
- Verified: `unwrap(body: string, { headers, key = this._client.<option> }): <Event>`; a missing key throws
  `<Client>Error` naming the option and its env var; the key is passed to `new Webhook(key)` for `base64`
  and `new Webhook(key, { format: 'raw' })` for `utf8`; `verify(body, headers)` runs, then `JSON.parse`.
- Unverified: `(body: string): <Event>`, JSDoc saying it skips verification (contract 8).
- An unknown discriminator still parses (the union's open form, F19).
- `vendor/standard-webhooks-vectors.json` lives in the writer spec's fixture folder with its source and
  licence line; the spec fixes the clock with `vi.setSystemTime(vector.timestamp)`.

**Tests:** `unwrap verifies each vendored vector`; `unsafe_unwrap has one parameter` (F17 acceptance 5,
writer half); `no key throws AcmeError naming ACME_WEBHOOK_SECRET`; `utf-8 encoding writes format raw`;
`an SDK without a verified method has no dependencies`; `with one, dependencies is {standardwebhooks: <pin>}`.

- [ ] Steps 1–5. Commit `feat(target-typescript,artefacts): write webhook unwrap methods on standardwebhooks`.

### Task 81: Webhook fixture and scenarios (MB-16)

**Files:** `conformance/fixtures/webhooks/` (OpenAPI 3.1 with `webhooks: card.created, card.updated`,
discriminator `type`; resource `webhooks` with `unwrap` (`webhook_key_opt: webhook_secret`), `unwrap_raw`
(`{name: webhook_raw_secret, encoding: utf-8}`), `unsafe_unwrap` (`null`)); `scenarios/webhooks/*.yml`;
[F17](../../02-spec/f17-webhooks.md) status note. Routes are empty and so are the expected requests.

**Scenarios** (`webhooks` row; each a `webhook` signing directive):
- `f17-acceptance-1`: `whsec_` key, `valid` → result is the `card.created` event.
- `f17-acceptance-2`: `[stale, valid]` → accepted.
- `f17-acceptance-3`: two calls, offsets −301 and −299 → error `errorClass webhook_verification` (task 66's
  neutral key for `WebhookVerificationError`, kind `client`), then the event.
- `f17-acceptance-4`: `alterBodyAfterSigning` → the verification error.
- `f17-acceptance-5`: `webhooks.unsafe_unwrap` with only `body` and no `webhook` directive → the event.
  Its other half, "only the unverified method is generated", is task 80's writer test (`unsafe_unwrap has
  one parameter`), since one config method writes one method.
- `f17-missing-header` (`omitHeaders: [webhook-id]`), `f17-utf8-key`, `f17-unknown-event`, `f17-no-key`
  (kind `client`, message names the env var).

- [ ] Steps 1–5 as task 70. Commit `test(conformance): prove webhook verification and unwrap as scenarios`.

---

## Lane F: F20 completion

### Task 82: `targets.*.skip` for every target, `Config/TargetDependencyMissing`, `f20-acceptance-6`

**Files:** config `interfaces/i-targets-config.ts` (one optional key per target name, each typed
`ISkippableTargetConfig { skip?: boolean }`, which the TS and Python interfaces extend; new
`interfaces/i-skippable-target-config.ts`), `honoured-keys.constant.ts` (`targets.*.skip`), a new
`constants/target-dependencies.constant.ts` (`terraform` and `cli` need `go`; `sql` needs `python`),
`services/unhonoured-key-report.service.ts` (raises the dependency finding beside `inspectTargetName`);
core `build-source.service.ts` `listEnabledTargets`; `apps/cli/src/services/cli-program.acceptance.spec.ts`.

**Pinned.**
- A target with `skip: true` is not enabled (D21), for every name: not built, no target Warning, its keys
  still schema-checked.
- `Config/TargetDependencyMissing` (Error) at `targets.<target>` when an enabled target's dependency is not
  enabled, naming it.
- **`f20-acceptance-6`** is a named CLI acceptance test, not a scenario: it is about the build, which the
  conformance format cannot express, so D66 (re-express runtime acceptance as scenarios) does not apply.
  `targets: {typescript, kotlin}` builds TypeScript, reports `Config/NotYetHonoured` (Warning) naming F25
  and phase 4, and writes no Kotlin output.

**Tests:** `targets.python.skip true raises no target Warning`; `terraform without go raises
TargetDependencyMissing at targets.terraform`; `terraform with go skipped raises it too`; `f20-acceptance-6`.

- [ ] Steps 1–5 (with `packages/core apps/cli`). Commit `feat(config,core): honour skip on every target and check target dependencies`.

### Task 83: `stainlex conformance` (MB-14)

**Files:** apps/cli `constants/later-phase-commands.constant.ts` (drop `conformance`),
`services/command-registration.service.ts`, `interfaces/i-conformance-command-options.ts`,
`schemas/conformance-result.schema.ts` (registered for `schema --result`), `services/exit-code.service.ts`,
the pretty and JSON reporters; core `interfaces/i-conformance-request.ts` (`scenarioIds` →
`scenarioPatterns: readonly string[] | null`), `i-conformance-report.ts` (`uncoveredRows: ContractRow[]`),
`conformance-runner.service.ts` (patterns; the row audit); spec files beside each. Every caller of
`scenarioIds` (`grep -rn scenarioIds packages apps test`; at least `test/e2e/m2a-conformance.e2e.spec.ts`,
harness task 19, and the core runner spec) moves to `scenarioPatterns`.

**Pinned.**
- `stainlex conformance --target <t> [--scenario <pattern>]... [--format pretty|json]` (F42, design §5.2).
- MB-14 matching. The **row audit** runs on an unfiltered run: `uncoveredRows` lists each `ContractRow`
  except `harness` with no passing scenario; any entry makes the run fail.
- Exit codes: 0 all pass; 1 a failed scenario or an uncovered row; 2 unknown target, invalid scenario or
  a pattern matching nothing; 3 internal. **This supersedes harness task 18's rule** that an unknown id is
  a failed result (`no scenario has this id`): a pattern matching nothing now throws a `DomainException`
  (exit 2), and task 18's spec case is rewritten in this commit.
- **Expected red window.** From this task until tasks 70, 74 and 81 land, an unfiltered run reports
  `uploads`, `streaming` and `webhooks` as uncovered and exits 1. No per-task gate runs `conformance`
  unfiltered; the e2e entry runs scenarios by id and asserts coverage only from task 85.
- Pretty output: one `PASS <row>/<id>` or `FAIL <row>/<id>` line each, failures indented, then a summary
  `N passed, M failed; rows covered k/12`. JSON: `{ schemaVersion, target, runtime, results, uncoveredRows,
  isFailing }`, validated by the schema.

**Tests:** `conformance is no longer a later-phase command`; `--scenario retries/* runs only that row`;
`a pattern matching nothing exits 2`; `a failed scenario exits 1`; `an unfiltered run with no webhooks
scenario reports uncoveredRows [webhooks] and exits 1` (fakes); `--format json validates`.

- [ ] Steps 1–5. Commit `feat(cli,core): add stainlex conformance with patterns and the row audit`.

### Task 84: The runtime-matrix runner (MB-15; installs approved, D72)

**Files:** conformance `interfaces/i-driver-run-request.ts` (`executable: string`, default
`process.execPath`); core `child-process.driver-runner.ts`, `i-conformance-request.ts` (`runtime: string |
null`), `conformance-runner.service.ts` (reports `runtime` name and `--version`); cli `--runtime <executable>`.

**Pinned.**
- **Not user-gated** (reconciled 2026-11-06, R6): the user approved installing Node 22 and Bun locally with
  M2-Q9 (D72). The controller installs them (`nvm install 22`; Bun's installer) before step 5 and records
  the versions; an install that fails is recorded as a gap with its cause, as Node 18 and Deno are.
- The runner never gates: the record is the per-runtime pass count and each failure with its cause, on
  [F20](../../02-spec/f20-target-contract.md) and [F21](../../02-spec/f21-typescript.md) status notes. Node
  18 and Deno are listed as gaps until M3 (D72). A Node 22 or Bun failure caused by the runtime is fixed in
  the owning runtime file when small, else recorded with an owner.

**Tests:** `the runner spawns the given executable with the driver script`; `the report names runtime and
version`; `--runtime with a missing file exits 2`.

- [ ] Steps 1–4, then run `stainlex conformance --target typescript --runtime <node22>` and `--runtime bun`
  and write the record. Step 5: commit `feat(core,cli): run conformance on other runtimes and record the matrix`.

### Task 85: `f20-acceptance-2`, `f20-acceptance-5` and the coverage assertions

**Files:** `conformance/scenarios/retries/f20-acceptance-2.yml`; core
`conformance-runner.acceptance.spec.ts` (unit-process); `ConformanceRunnerService` takes its directories
(`IConformanceDirectories`) from the module, defaulting to the package constants;
`test/e2e/m2a-conformance.e2e.spec.ts` (two assertions).

**Pinned.**
- `f20-acceptance-2` (`client-core`, assumption 7): 503, 503, 200 → three requests, `idempotency-key`
  `present` then `sameAs 0` twice, `x-stainless-retry-count` `0`, `1`, `2`, `backoff` gaps 500 and 1000.
- `f20-acceptance-5`: the runner, built on a temporary scenarios directory with one new scenario on `basic`
  in an existing mode, passes with the driver unchanged.
- `every contract row has a passing scenario` (the audit); `every documented item has its scenario`, by
  id: the ten statuses (`f16-acceptance-1`), every pagination kind (protocol 55's list), the five handler
  actions (`f14-acceptance-1..3`, `f14-handler-continue`), each query format protocol task 52 lists, and
  the multipart formats (`f15-acceptance-2`, `-3`). A format with no scenario fails, naming it.

- [ ] Steps 1–5. Commit `test(conformance): add F20 acceptance 2 and 5 and the coverage assertions`.

---

## Close

### Task 86: Trackers, status notes, pending work and parity amendments
- [Spec index](../../02-spec/index.md): rows F14, F15, F17, F20, F42. [F42](../../02-spec/f42-stainlex-cli.md)
  status: `conformance` built. [Pending work](../../05-roadmap/pending-work.md): tick the M2b rows; NDJSON
  request bodies to M3. [Parity gate plan](parity-gate-plan-v1.md): a dated "§13. Amendments during M2b"
  listing the retired refusals and the promoted cases.
- [ ] `python tools/verify-wiki.py` PASS. Commit `docs(wiki): close M2b trackers, pending work and parity amendments`.

### Task 87: The M2b proof run
- `pnpm build`, then `node apps/cli/dist/main.js conformance --target typescript` on Node 24: exit 0, rows
  covered 12/12. `pnpm check` exit 0. `pnpm test:parity`: **39 passed, 3 skipped** (M2a's 43 / 3, less tasks 69 and 73's four retired refusals). M1 and M2a e2e green.
  `python tools/verify-wiki.py` PASS. Record the run on the F20 status note.
- [ ] Commit `test(e2e): record the M2b conformance proof`.

### Task 88: The benchmark re-run (controller-run)
- **Gate:** ≥ 9 GB RAM free (the per-milestone run is approved; reconciled 2026-11-06, R6); the controller
  waits rather than shrinking the run. `pnpm benchmark`, serial, 6 GiB heap cap. Bound ≤ 100
  pruned of 3,645 (design §4.4). Record by kind and owner on the [M1b benchmark](m1b-benchmark-v1.md) page.
- [ ] Commit `docs(wiki): record the M2b benchmark re-run`.

---

## Names to confirm

Suggest-and-confirm; none is used until confirmed. Appendix §B already proposes `core/uploads.ts`,
`internal/uploads.ts`, `internal/to-file.ts`, `core/streaming.ts`, `internal/decoders/{line,jsonl}.ts`, the
CLI and `consumeStream`.

| Kind | Proposed | Task | Alternatives |
|---|---|---|---|
| Branch | `m2b-capabilities` (D74) | — | — |
| Services (sdk-model) | `SchemaReferenceWalkService`, `AliasMethodMappingService`, `MediaTypeChoiceService`, `StreamingModelService`, `WebSocketMethodService`, `WebhookUnwrapMethodService` | 61, 67, 71, 75, 79 | fold the last three into `ResourceMappingService` |
| Enums (sdk-model) | `PrimitiveKind.file`, `RequestEncoding`, `ResponseKind`, `StreamFormat`, `StreamingMatch`, `StreamingAction`, `WebhookKeyEncoding` | 67, 71, 79 | `BodyEncoding` |
| Model | `IMultipartSettingsModel`, `IMethodStreamingModel`, `IStreamingHandlerModel`, `IWebSocketMethodModel`, `IWebhookUnwrapMethodModel`, `IWebhookKeyModel`; `ISdkModel.{multipartSettings, streamingHandlers}`, `IClientModel.requiresWebSocketDependencies` | 67–79 | — |
| Template slots | `UploadsSlot.multipartArrayFormat` (value); `StreamingSlot.{sseEventHandlers, jsonlLineHandlers}` (blocks) | 68, 72 | one `streamingHandlers` block |
| Runtime | `core/websocket.ts` (`WebSocketConnection`), `internal/ws/{node-socket, browser-socket, close-codes}.ts`, `internal/shims.ts` | 68, 76 | `lib/ws` |
| Generated | `<Resource>WS` (`ws.ts`), `<Resource>WebSocket` (`websocket.ts`); `<Base>Base`, `<Base>NonStreaming`, `<Base>Streaming` | 73, 77 | `<Resource>Socket` |
| TS services | `StreamingMethodService`, `StreamingHandlerFillService`, `WebSocketFileService`, `WebhookMethodService` | 73, 77, 80 | — |
| Harness | `ResponseEnd`, `IRecordedPart`, `IExpectedPart`, `IExpectedBytes` (`byteCycleSize`), `IScriptedBinary`, `IFileArgument` (`$file`), `FileSource`, `IWebSocketStep`, `ConformanceCallShape`, `IConformanceWebSocketEntry`, `IWebhookSigning`, `WebhookSignatureKind`, `missing`; modes `downloadToFile`, `webSocketSession`; actions `chunks`, `binary`, `webSocket` | 63–66 | `echoMultipart` (dropped, MB-11) |
| Neutral names | request option `reconnect`; error class key `webhook_verification` | 65, 66 | — |
| Fixtures | `uploads`, `uploads-repeat`, `streaming`, `streaming-handlers`, `streaming-default`, `websocket`, `webhooks` | 70–81 | — |
| Config | `ISkippableTargetConfig`, `target-dependencies.constant.ts` | 82 | — |
| CLI, core | `--scenario <pattern>`, `--runtime <executable>`, `scenarioPatterns`, `uncoveredRows`, `IConformanceDirectories`, `conformance-result.schema.ts` | 83–85 | `--grep` |
| Parity | `Milestone.m2b = 'M2b'` | 69 or 73 | — |

**Appended 2026-11-07 (M2b task 66 review, finding 1 and 6).** The error class key
`webhook_verification` in the names row above is owned by **65 and 81 (after client 31)**, not 66: task 66
found no `IExpectedError.errorClass` to hold it. Task 81 therefore maps `WebhookVerificationError` to
`webhook_verification` (kind `client`) in the driver's error-class table, beside client task 31's keys,
with a spec. Its scenarios write every base64 signing key with its `whsec_` prefix, because the harness
decides the key encoding from the prefix (an UNCONFIRMED harness rule).
