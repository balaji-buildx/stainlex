---
title: "Pending work: carried out of M2b"
status: living list, written 2026-11-07 (M2b task 86, part 1)
---

# Pending work: carried out of M2b

Companion to [pending work](pending-work.md). Task 86 swept the M2b and M2a ledgers, the review reports and the
overnight decision log (OD-40 sets the owners for the first batch). Each row is dated 2026-11-07, names an owner, and
cites the task or ruling it came from. Owner `none` means no task is scheduled; the item is recorded, not forgotten.
Rows are removed when they land, as on the main page. The parity amendment and the final tallies are written in
part 2 (section 7), after task 87's proof run.

## 1. Owed to the closing tasks

| Item | Owner | Source |
|---|---|---|
| An undocumented key inside a skipped target with no writer (`targets.python.optoins`) is not reported; red-first test and fix in the unhonoured-key report | Task 85 | OD-40 (1); task 82 review |
| `f20-acceptance-2` (503, 503, 200) and `f20-acceptance-5` (row audit, `IConformanceDirectories`) | Task 85 | F20 acceptance |
| `f20-acceptance-6` asserts the Kotlin warning's key path `targets.kotlin` and no Error | Task 85 | task 82 review, minor 3 |
| A form-urlencoded body with `send_as_body_param` has no writer test | Task 85 | M2a integration review |
| A WebSocket error raised after the session's iterator ended kills the driver; fix before the first WebSocket error-outcome scenario | Task 85 | task 78 review, concern 3 |
| Integration fixups: the WebSocket handshake sends every credential ignoring per-endpoint `__security`; the handshake API-key header is unasserted; binary and text bodies silently drop `send_as_body_param`. Verify the outcome before relying on them | Task 85 | M2a integration review |
| `errorClass` is free text in `scenario.schema.ts`; an enum is optional once a second target lands | Task 85 (optional) | M2a client task 31 review |
| Rerun the runtime matrix on Node 22.23.4 and Bun 1.2.19 (15/15 each, rows covered 2 of 12 at task 84); record the Node 18 and Deno gaps | Task 87 | task 84; ledger ruling |
| `python tools/verify-wiki.py` PASS on the M2b tip | Tasks 86 and 87 | M2b exit criterion 14 |
| Authentication and pagination scenarios (the two uncovered rows) arrive with M2a protocol tasks 46 and 55, at the second M2a merge | M2a protocol 46 and 55 | closing-tasks scan |

## 2. Task 86 rows (no other owner)

| Item | Owner | Source |
|---|---|---|
| `BaseStainlexClient` constructor (complexity 13) and `makeRequest` (19) break the complexity cap; size lint is off in the runtime tree | none | task 68 review |
| A client `stringifyQuery` override is honoured on the query path but ignored by the generated form-urlencoded call (F15 "Still open") | none | task 70 |
| `x-stainless-pagination-property` keys other than `purpose` on a spec schema stay `Config/NotYetHonoured` | M3, F13 | OD-7 |
| M1b task 40 minor 4: needs the config location on `IUnwritableShape` and the origin on `ISecuritySchemeModel` | none | M2a protocol ledger |
| `typescript.module.ts` and `resource-file.service.ts` sit at the 300-line cap; the next change to either must extract | none | task 73 report |
| The `Record<string, string>` webhook `headers` type could be widened; Task 77 optional cases (non-object variant, nullable union, composed model, cross-resource clash) | none | tasks 80, 77 reviews |
| `TypeReferenceService` keeps one-line delegations `resolveSchema` and `findSchema`; point consumers at `SchemaReferenceWalkService` | none | task 61 review |
| Task 64 optional: memoise `hashByteCycle`, stream-hash the download | none | task 64 re-review |
| Task 30 minor 5 (mutations of the `stainless-node-retry-` pattern and elapsed timeout); task 26 non-blocking items (a null header dropping a config header untested; inert-path scan breadth) | none | M2a client tasks 30, 26 |
| Task 22 N2: `clientMemberNames` must gain `withOptions`, `_options`, `defaultQuery`, `defaultIdempotencyKey`, `idempotencyHeader`; closure not evidenced | none | M2a client task 22 re-review |
| Task 69 minors sent to the task 70 brief (derivation-log header note; `test-value.service.ts` at 297 of 300); closure not evidenced | none | task 69 report |
| A reconnect attempt whose `buildRequest` throws swallows the cause (the OpenAI SDK does the same) | none | task 76 review |
| `multipartFormRequestOptions` does not check `_client` for FormData support; a retried `ReadableStream` ends as a connection error | none | task 68 report |
| A JS caller passing an unknown `environment` string to a server-variable SDK gets a bare `TypeError` | none | M2a client task 25 review |
| F10: whether an explicit `default_env_prefix` is re-cased | none | M2a client task 24 |
| No scenario covers the `skip: [node]` route, a JSON Lines block with a `[DONE]` line, or a server `type: 'error'` WebSocket event | none | tasks 74, 77 reports |
| Standard Webhooks test vector vendored from memory, HMAC-confirmed but not fetched (UNCONFIRMED) | none | task 80 report |
| `fileInDeclaredModel` walk covers only the property-`$ref` route; `allOf`, `deduplicate` and `$ref` siblings untested | M2c Task 116 | tasks 67, 69 |
| Wiki-only minors: docs still say "JSON-object body"; the doc at `typescript.module.ts` lines 186 to 189 is stale | Task 86 part 2 | M2a integration review |

## 3. M3 rows

| Item | Owner | Source |
|---|---|---|
| JSON error document on exit 2 under `--format json` | M3, F42 | OD-40 (3); task 83 review |
| Coercing `read_env` values for non-string options (UNCONFIRMED kept) | M3, F10 | OD-40 (5) |
| NDJSON request bodies (`nonJsonRequestBody`) | M3, F15 | task 69 |
| `streamingMethodShape` refusals | M3, F14 | task 73 |
| `stream_event_model: messages.message_stream_event`; parity events typed `Message`, not `RawMessageStreamEvent` | M3, F14. **2026-11-10 (M3 task 240):** a config input, owner the real Stainless config (phase 2, `stainlex adopt`): the derived parity config gives no `stream_event_model` and `RawMessageStreamEvent` is no spec component (task 223b); see the [F14 status page](../02-spec/f14-streaming-and-websockets-status.md) | task 73 review |
| Lifting `duplicateAuthHeader` under per-endpoint security | M3, F11. **2026-11-10 (M3 task 235):** re-owned to F11 (phase 2), because no source shows two schemes sharing a header and a request without `__security` would still collide; see the [F11 page](../02-spec/f11-authentication.md) | OD-43 |
| `surface.check-2-diff` | M3 | M2a client task 25 |
| Node 18 and Deno matrix runs | M3 | D72 |

## 4. M2c rows

| Item | Owner | Source |
|---|---|---|
| `fileInDeclaredModel` stays a documented refusal; decide whether to type the model's file as `Uploadable` | M2c Task 116 | OD-40 (2) |
| A user model named `Stream`, `JSONLDecoder` or `Errors` shadows a runtime import (`reservedTypeNames` covers only `Array` and `Record`) | M2c F21 name-collision work | OD-40 (4) |
| `browserGuard` and `clientMemberCollision` | M2c F21 | M2a client tasks 22 to 26 |
| Both-sided models get `X` plus `XParam` | M2c tasks 108 to 110 | OD-6 |
| Make `api_token`, `api_key` and `api_email` nullable once `testCredentialOptionNames` fills one alternative (three `ClientOpt/UnnecessarilyRequired` warnings stay) | M2c | OD-4 (done in task 122: `derive-benchmark-config.ts` makes them nullable; the benchmark itself not re-run) |

## 5. M2a items still open on their own tasks

Recorded so the second M2a merge is not read as complete. The first M2a merge into M2b is `283983c` (OD-38).

| Item | Owner | Source |
|---|---|---|
| Platform headers through `OptionTransportService`; `omit_stainless_headers` stays `NotYetHonoured` | M2a Task 32 | M2a client tasks 26, 29 |
| Redaction list must include auth-bound transports | M2a Task 34 | M2a client task 26 |
| OAuth2 writer items: `authFields`, `authReplay` and `replayWithFreshToken` only for an `oauth2` scheme with a `tokenUrl`; `internal/oauth.ts` under the same condition; the `#selectHelpers` test; the `isSelectionWritten` red-first test; retire refusal `oauth2ClientCredentials` | M2a Task 45 | M2a protocol task 44 |
| Replay keeps the remaining retries (OD-37); re-check the token request's `Idempotency-Key` | M2a Task 46 | OD-37 |
| `wire.models.list.page-result` is still an expected failure | M2a Task 55 | M2a protocol task 49 |
| OD-9 doc correction (the M2a pages say 42/3, the branch shows 43/3); closure not evidenced. Task 86 part 2 writes the dated note if task 57 did not | M2a Task 57, then task 86 part 2 | OD-9, OD-44 |
| Attribution script must match `beside additionalProperties` so R34 refusals group; closure not evidenced | M2a Task 58 | M2a protocol task 50 review |

## 6. Decisions and names awaiting confirmation

- **Decision-log amendments:** OD-15 is retired by task 83; OD-33 narrows OD-12; OD-34 diverges from lithic. Owner: task 86
  part 2, with the parity amendment.
- **Renames chosen but unconfirmed (suggest-and-confirm, the user decides):** `configPointer` to `configKeyPath`
  (tasks 75, 77, 79); `IStreamingCall` to `IMethodCall` (task 73); `IWebSocketType` to `IMethodOwnedType` (task 80);
  `readOptionValue` to `resolveOptionValue` (task 24); `applyBracketNames` to `mapToBracketFreeParameters` (task 48).
- **Other new names** from M2a tasks 21 to 31, protocol tasks 42 to 51 and M2b tasks 61 to 83 are unconfirmed. They are
  listed per task in the swept draft (`.superpowers/sdd/m2b-capabilities-plan-v1/task-86-input-draft.md`, section 4),
  with `MethodImportService`, `renderDefaultedBody`, `renderResourceHeaders` and the OD-26 names added.
- **UNCONFIRMED behaviours:** each is already labelled on its feature page's status note (the draft's section 3 lists
  them by ruling). None gains a source here.

## 7. Part 2 appends (2026-11-07, after the task 87 proof run)

Task 87 proved the M2b tip at `e66d194` (conformance 117 passed, 0 failed, 12/12 rows; parity 39 passed, 3 skipped).
Section 1's rows owned by tasks 85 and 87 are closed by that run, except as listed here. The parity amendment is
[section 14 of the parity gate plan](../07-implementation/phase-1/parity-gate-plan-v1.md).

| Item | Owner | Source |
|---|---|---|
| Bun 1.2.19 `uploads/f15-acceptance-5` (the 32 MiB download) times out after 60 s with only the first 64 KiB written; a bare Bun `fetch` with `pipeline` is fine, so the cause is in the SDK and driver path and is not found | M3, runtime matrix (D72); proposed by task 87, not yet confirmed | task 87 report |
| A WebSocket upgrade rejected with 401 under OAuth2 does not invalidate or replay the token; M2a's replay lives only in `makeRequest`. Untested | M3, F14 and F11 | M2a integration review 2, concern 3 |
| An enabled target with no writer, whose inner undocumented keys go unreported (P1) | M3, F20 | task 85, OD-40 |
| A verb target on `webSocketSession` is refused as "mode not available"; neither side specified it | none | M2a integration review 2, concern 4 |
| The runtime-matrix gap: Node 18 and Deno are not installed and not run | M3 (D72) | task 87 report |
| `pnpm check` was run in its parts, not as one command | none | task 87 report, concern 3 |
| `e66d194` widens an SDK runtime file (`internal/ws/node-socket.ts`) beyond a "record only" proof run; it only widens what is accepted | none (recorded for review) | task 87 report, concern 2 |
| `wire.models.list.page-result` is still an expected failure (the derived config has no `pagination` block) | M2a Task 55 (section 5) | parity gate plan section 14 |
| Benchmark (Task 88) and the "at most 100 refused methods" bound | combined M2c run (OD-48) | OD-48 |

**Decision-log amendments.** The overnight decision log already carries all three: the OD-15 amendment (the separate
`unknownScenarioIds` list is retired by task 83), OD-33 (it narrows OD-12) and OD-34 (it diverges from lithic). Nothing
is owed.

**OD-9 correction.** The M2a pages' "42/3" is corrected in
[parity gate plan section 13](../07-implementation/phase-1/parity-gate-plan-v1.md) (M2a task 56, task 57), which
supersedes it with 43 / 3. Section 14 carries the M2b figure.

**Derivation log.** The merged 39 / 3 entry the integration report found missing is now in
`test/parity/anthropic-0.85.0/derivation-log.md`.

**Names to confirm (suggest-and-confirm; the user decides), from the two M2a integrations.** All three are
UNCONFIRMED:
- `createClientAuthHeaderService` (private function in `typescript.module.ts`);
- `ClientModelService.resolveClientNames`;
- the `ResolvedTarget` alias in `call-runner.ts`.

**Index statuses flipped** by part 2: F17 `built`; F14, F15 and F20 `in-progress` (each owns an item above). F42's
"Built" note (`f42-stainlex-cli.md`, task 83) was verified present.

## Related

- [Pending work](pending-work.md) — the main list.
- [Spec index](../02-spec/index.md) — the build tracker.
