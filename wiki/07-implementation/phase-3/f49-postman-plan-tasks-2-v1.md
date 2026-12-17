---
title: F49 Postman collection plan, tasks 2 (v1) — the generate lane (1404–1409), the push lane (1410–1413), the close (1414–1417)
version: 1
status: draft 2026-12-17, awaiting the maintainer's decisions PC-1 to PC-17 (design §0)
milestone: F49
---

# F49 Postman collection plan, tasks 2

The generate lane, the push lane and the close of the [F49 plan](f49-postman-plan-v1.md), whose global constraints
and review focus apply. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Context: [design](f49-postman-design-v1.md) §2–§3 and
[design 2](f49-postman-design-2-v1.md) §4–§8. Each brief is written for the recommended option of the PC-rows it waits
on. Paths are under `packages/postman/src` unless stated.

---

## Generate lane (1404–1409)

### Task 1404: the method index and the request match (M)
- **Files.** `services/postman-method-index.service.ts` (`listKeptMethods(model): IPostmanMethodEntry[]`: the walk of
  design §3.2, client methods last, the drop rules); `services/postman-request-match.service.ts`
  (`toRequestKey(request: IPostmanRequest): string`, `toMethodKey(method: IMethodModel): string`,
  `pairRequests(...)`: design §3.4); `interfaces/i-postman-method-entry.ts` (`ILocatedMethod` plus its key and its
  folder path), `i-postman-request-pairing.ts`; the `Postman/RequestUnmatched` and `Postman/MethodNotConverted`
  rows on [F4](../../02-spec/f04-diagnostics.md) and the regenerated catalogue.
- **Tests.** `it('drops a method with document: false')`; `it('drops a method under a resource with document:
  false')`; `it('drops a method skipped for every enabled target')`; `it('keeps a method skipped for one target')`;
  `it('keeps a method of a custom resource')`; `it('lists a client method at the root')`; `it('keys GET and DELETE on
  one path apart')`; `it('matches :card_id to {card_id}')`; `it('matches names holding - and .')`; `it('ignores an
  operation's own server when keying')`; `it('raises a Note for a WebSocket method')`; `it('warns on a converter
  request that matches no method')`.
- **Commit:** `feat(postman): index the SDK's methods and match requests (F49)`. **Depends on:** 1403.
  **Waits on:** PC-3, PC-4.

### Task 1405: the assembler (L)
- **Files.** `services/postman-collection-assembler.service.ts` (`assemble(converted, pairings, model):
  IPostmanCollection`: folders per resource, nested, in config order; requests named by method path; descriptions;
  empty folders left out; unconfigured endpoints counted, not written; several methods on one endpoint: design §3.4);
  `interfaces/i-postman-assembly.ts` (the collection plus the counts the summary prints). Split into a folder builder
  and a request builder if the file nears 300 lines.
- **Tests.** `it('puts each request in its resource folder, nested')`; `it('names each request by its dotted
  path')`; `it('keeps the converter's URL, headers, body and responses unchanged')`; `it('owns one endpoint by the
  first method and names the alias')`; `it('writes no folder for a resource with no request')`; `it('counts the
  endpoints not in the SDK')`.
- **Commit:** `feat(postman): shape the collection like the SDK (F49)`. **Depends on:** 1404.
  **Waits on:** PC-1, PC-2, PC-5.

### Task 1406: identity and serialisation (M)
- **Files.** `services/postman-identity.service.ts` (`applyStableIds(collection): void`; UUID v5 from the keys of
  design §3.5 through `node:crypto` SHA-1; `toCollectionFiles(...)`: two-space JSON, LF, final newline, file names);
  `constants/postman-identity.constant.ts` (`postmanIdNamespace`).
- **Tests.** `it('derives the same ID from the same method path')`; `it('gives every item, response and the collection
  a v5 UUID')`; `it('writes byte-identical collections on two runs')`; `it('ends each file with one LF')`.
- **Commit:** `feat(postman): stable IDs and bytes (F49)`. **Depends on:** 1405.

### Task 1407: auth and environment files (M)
- **Files.** `services/postman-auth.service.ts` (design 2 §4.1–§4.2: variable names, collection auth, per-request
  exceptions, `noauth`, the placeholder rewrite); `services/postman-environment.service.ts` (design 2 §4.3);
  `interfaces/i-postman-auth-variable.ts`; the `Postman/AuthVariableUnbound` row on F4.
- **Tests.** `it('puts the first credential scheme on the collection')`; `it('sets per-request auth where the first
  alternative differs')`; `it('writes noauth for security: []')`; `it('names two API-key variables apart')`;
  `it('writes one environment file per SDK environment')`; `it('writes every auth variable empty and secret')`;
  `it('reads no process environment')` (a spec that sets a credential variable and scans every output byte).
- **Commit:** `feat(postman): collection auth and environment files (F49)`. **Depends on:** 1406.
  **Waits on:** PC-8, PC-9, PC-10.

### Task 1408: `stainlex postman generate` (M)
- **Files.** `services/postman-collection.service.ts` (the use case of design §3.1); `postman.module.ts`;
  `packages/core/src/postman.wiring.ts` (`createPostmanMethods`, design §2.4) and `core.module.ts`;
  `packages/core/src/interfaces/i-stainlex-core.ts` (`postman`), `i-core-options.ts` (`postmanPartOverrides`);
  `apps/cli/src/services/postman-command.service.ts` (the `postman` group and `generate` with `--out`, `--dry-run`);
  `apps/cli/src/constants/cli-command-groups.constant.ts`; `apps/cli/src/schemas/postman-result.schema.ts` registered
  in `schema --result` without a `schemaVersion` bump (the `preview` pattern); the reporter lines.
- **Behaviour.** Writes only under `--out`, overwriting its own file names; prints the files, the request and folder
  counts and the endpoints not in the SDK; exit 0, 1 (a stopped model or a failed conversion), 2, 3.
- **Tests.** `cli-program.postman.spec.ts`: `it('writes the collection and environments under --out')`; `it('lists
  and writes nothing with --dry-run')`; `it('prints the JSON document')`; `it('exits 1 when the spec does not
  load')`.
- **Commit:** `feat(cli): stainlex postman generate (F49)`. **Depends on:** 1407.

### Task 1409: goldens, validity and determinism (M)
- **Files.** `test/fixtures/postman/<fixture>/expected/` for the fixtures of design 2 §8;
  `packages/postman/src/services/postman-golden.spec.ts` (generate, compare byte for byte, validate against the v2.1
  schema); `tools/compare-determinism.mjs` (the fixtures join its list).
- **Tests.** `it('matches the golden for <fixture>')` per fixture; `it('validates every golden against the v2.1
  schema')`; the determinism compare passes twice.
- **Commit:** `test(postman): goldens for the fixtures (F49)`. **Depends on:** 1408.

---

## Push lane (1410–1413)

### Task 1410: the Postman API client (M)
- **Files.** `services/postman-api-client.service.ts` (`PostmanApiClient`, the `RunscopeApiClient` pattern: `readCollection(uid)`,
  `replaceCollection(uid, collection)`; design 2 §5.2–§5.4); `constants/postman-api.constant.ts` (default base URL,
  user agent, timeouts, retry limits, the 100 MB cap); `interfaces/i-postman-api-settings.ts` (base URL, key);
  `exceptions/`: `postman-api-key-missing`, `postman-access-denied`, `postman-collection-not-found`,
  `postman-rate-limited`, `postman-request-failed` (`.exception.ts` each); the `Postman/*` rows on F4.
- **Tests.** Over an in-memory `IHttpRequester` fake: `it('sends the key in x-api-key and nowhere else')`; `it('never
  puts the API key in a message')`; `it('maps 401 and 403 to Postman/AccessDenied')`; `it('maps a not-found 400 and a
  404 to Postman/CollectionNotFound')`; `it('retries a 429 at most twice, waiting Retry-After')`; `it('never retries an
  exhausted monthly quota')`; `it('refuses a collection over 100 MB before sending')`; `it('narrows the GET body')`.
- **Commit:** `feat(postman): the Postman API client (F49)`. **Depends on:** 1402. **Waits on:** PC-11, PC-14.

### Task 1411: the merge (L)
- **Files.** `services/postman-collection-merge.service.ts` (`merge(generated, remote, isPruning):
  IPostmanMergeOutcome`: the ownership table of design 2 §6, matching by the keys of 1404); `interfaces/
  i-postman-merge-outcome.ts` (the PUT body and the change report: added, changed, removed, kept, unchanged count);
  the `Postman/RequestKept` row on F4. Split folder and request merging into two services if near the cap.
- **Tests.** On recorded remote collections: `it('reuses the remote ID of every matched request')`; `it('keeps the
  collection description and scripts the team edited')`; `it('keeps a request's scripts and the examples the team
  saved')`; `it('keeps an unknown request and warns')`; `it('removes it with --prune')`; `it('matches a request
  renamed by hand')`; `it('reports no change and sends nothing when equal')`.
- **Commit:** `feat(postman): merge a push into the remote collection (F49)`. **Depends on:** 1406, 1410.
  **Waits on:** PC-12.

### Task 1412: `stainlex postman push` (M)
- **Files.** `services/postman-push.service.ts` (design 2 §5.1); `postman.module.ts` and `core`'s wiring (the
  requester and timer monitor binds); `apps/cli/src/services/postman-command.service.ts` (`push` with
  `--collection`, `--api-key-env`, `--api-url`, `--prune`, `--dry-run`; `POSTMAN_COLLECTION_UID` through
  `EnvService`); `packages/core/src/services/env.service.ts` and `schemas/env.schema.ts` (the two variables);
  `postman-result.schema.ts` (the push document).
- **Tests.** `cli-program.postman.spec.ts`: `it('exits 2 with no collection UID')`; `it('exits 2 with no key, before
  any request')`; `it('reads the UID from POSTMAN_COLLECTION_UID')`; `it('sends one GET and no PUT with --dry-run')`;
  `it('prints the change report as JSON')`.
- **Commit:** `feat(cli): stainlex postman push (F49)`. **Depends on:** 1411.

### Task 1413: the fake Postman API and the end-to-end spec (M)
- **Files.** `src/test-support/fake-postman-api.spec-support.ts` (design 2 §8: a loopback server storing one
  collection, scripted failures); `test/e2e/f49-postman.e2e.spec.ts` (the built CLI: generate petstore, push twice;
  a 429 then success; a 401).
- **Tests.** `it('pushes, then finds nothing to change')`; `it('waits out one 429')`; `it('exits 1 on a 401 with
  Postman/AccessDenied')`; the specs construct only `LoopbackOnlyHttpRequester`.
- **Commit:** `test(postman): fake Postman API and e2e (F49)`. **Depends on:** 1412.

---

## Close (1414–1417)

### Task 1414: docs and the CI guide (S)
- **Files.** `docs/cli/commands/postman.md`, `postman-generate.md`, `postman-push.md` (generated blocks through
  `apps/cli/tools/generate-cli-reference.mjs`); `docs/cli/guides/postman.md` (design 2 §7) and the guides index;
  `docs/cli/environment.md` (a Postman section: `POSTMAN_API_KEY`, `POSTMAN_COLLECTION_UID`); `docs/cli/exit-codes.md`
  (the per-command row and the code 1 sentence); `apps/cli/README.md`'s Commands section.
- **Tests.** `pnpm harness` (the CLI reference `--check`); the docs build if one exists.
- **Commit:** `docs(cli): stainlex postman and the CI guide (F49)`. **Depends on:** 1409, 1413.

### Task 1415: wiki notes (S)
- **Files.** [F42](../../02-spec/f42-stainlex-cli.md): a dated note (the `postman` group; `push` is the third network
  path, after `--allow-remote-refs` and the user's own git and registry calls, by D158);
  [F49](../../02-spec/f49-postman-collection.md): a status note; [F4](../../02-spec/f04-diagnostics.md): the
  `Postman/*` codes' "Specified on F49"; the spec index's status.
- **Commit:** `docs(wiki): F49 built notes`. **Depends on:** 1414.

### Task 1416: names and the real-workspace proof (S)
- **Do.** Apply the confirmed names of the [names page](f49-postman-names-to-confirm-v1.md) repo-wide and mark rows
  "Applied <date>". Then, **with the maintainer** (their key, their workspace, never a CI secret of the project):
  generate petstore, import it, push a change, fork it in a second workspace and pull; answer R-1 to R-7 of design 2
  §10. Record each answer, the commands and the date on `f49-postman-proof-v1.md` (create; folder index row).
- **Commit:** `docs(wiki): F49 names applied and the workspace proof`. **Depends on:** 1415.
  **On the maintainer:** the key and the 20 minutes.

### Task 1417: the gate (M)
- **Do.** `pnpm check`; the determinism compare; `python tools/verify-wiki.py`; `python tools/check-phase-gate.py
  --self-test`; `pnpm pack:cli` and the tarball e2e (the bundle carries the converter; size recorded). Fix rounds as
  the reviews need.
- **Depends on:** 1416.

---

## Self-review

- **Spec coverage.** F49's must-do lines: converter and pin (1400, 1403), regroup and rename (1404, 1405), drops
  (1404), environment file (1407), command and no key (1408, 1412), push semantics (1410–1412), forks (1416), CI
  (1414), P8 (D158, 1415). Acceptance 1–2 (1409), 3 (1404, 1405), 4 (1407, 1410), 5 (1411, 1413), 6 (1410, 1412),
  7 (1414).
- **No placeholders.** Every brief names its files, its interfaces and its tests; the commit subjects follow the repo's
  conventional commits.
- **Consistency.** Keys are built once (1404) and reused by the merge (1411); IDs once (1406); one requester and timer
  binding (core), shared with the monitor.
