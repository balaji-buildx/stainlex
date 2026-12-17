---
title: F49 Postman collection plan (v1) — constraints, review focus, the task index, order and estimate, the seams (1400–1403)
version: 1
status: draft 2026-12-17, awaiting the maintainer's decisions PC-1 to PC-17 (design §0) and the names page
milestone: F49
---

# F49 Postman collection plan

> **For agentic workers:** use superpowers:subagent-driven-development. Each task's brief is its section below or on
> [tasks 2](f49-postman-plan-tasks-2-v1.md) (the generate lane, the push lane, the docs and the close). Read the
> [F49 design](f49-postman-design-v1.md) and [part 2](f49-postman-design-2-v1.md) once for context; a brief cites a
> design section, never restates it.

**Goal.** Build [F49](../../02-spec/f49-postman-collection.md): `stainlex postman generate` writes a deterministic
Postman collection v2.1 and its environment files from the spec and config, shaped like the SDK; `stainlex postman
push` replaces the content of an existing collection in the user's workspace through the Postman API, keeping what the
team edited. Stainlex is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration.

**Spec.** [F49](../../02-spec/f49-postman-collection.md), [F42](../../02-spec/f42-stainlex-cli.md),
[F4](../../02-spec/f04-diagnostics.md), [F6](../../02-spec/f06-resources-and-methods.md),
[F11](../../02-spec/f11-authentication.md); the rulings D155–D158 in the
[decision log — phase 3, F49](../../06-decisions/decision-log-phase-3-f49.md). **Every task is written for the
recommended option of each PC-decision.** A ruling against one changes the briefs that list it under "Waits on"
before dispatch.

**Branches.** An integration branch from `develop`, named by the controller; lanes stack on it in
`C:/AtoaWorkspace/stainlex/worktrees/<lane>` (check a lane is free first). Merged into `develop` by PR (D141).

## Global constraints

- **Engineering standards hold** ([code conventions](../conventions/code-conventions-v1.md),
  [naming conventions](../conventions/naming-conventions-v1.md)): file and function limits, ports not globals,
  `I`-prefixed interfaces in `interfaces/`, typed exceptions in `exceptions/`, no `eslint-disable`, detailed JSDoc.
- **The converter does the conversion** (D156). No task reimplements what `openapi-to-postmanv2` does; the layer only
  regroups, renames, drops, sets auth, derives IDs and merges. Pinned at exactly `6.4.6` (PC-17), no range.
- **P1.** No `stainless.yml` key is read or added; every setting is a flag or an environment variable (D157).
- **P3.** Goldens and the determinism compare on every lane tip. Randomness only through the seeded `IRandom`; no
  clock reaches a file.
- **P8.** No network in a spec: push specs use the fake Postman API over loopback (`LoopbackOnlyHttpRequester`).
  `generate` never opens a socket. `push` talks only to `--api-url`, with the user's key (D158). No telemetry.
- **Secrets.** No credential value is written to a file, a message, a log or `--format json`; the API key appears
  only in the `X-API-Key` header.
- **No regression.** `build`, `lint` and every existing golden are unchanged: F49 adds a command group and a package.

## Review focus

Each failure mode is pinned by a named test; a reviewer checks it exists and fails without the fix.
1. **Output is not deterministic.** `it('writes byte-identical collections on two runs')` (1406, 1409).
2. **A secret reaches a file or a message.** `it('writes every auth variable empty and secret')` (1407);
   `it('never puts the API key in a message')` (1410).
3. **Push loses the team's edits.** `it('keeps the collection description and scripts the team edited')` (1411).
4. **Push churns item IDs, so forks see every request replaced.** `it('reuses the remote ID of every matched
   request')` (1411).
5. **A hidden or skipped method leaks into the collection.** `it('drops a method with document: false')`,
   `it('drops a method skipped for every enabled target')` (1404).
6. **A request is silently dropped.** `it('warns on a converter request that matches no method')` (1404).
7. **An upgrade of the converter slips in.** `it('pins openapi-to-postmanv2 to exactly 6.4.6')`,
   `it('seeds the faker it requires')` (1403).
8. **Rate limits loop or hide a quota.** `it('retries a 429 at most twice')`, `it('never retries an exhausted
   monthly quota')` (1410).
9. **A collection Postman cannot import.** Every golden validates against the v2.1 schema (1409).
10. **A spec reaches the network.** Push specs construct only the loopback requester (1410, 1413).

---

## Task index

| Tasks | Lane | Sizes | What | Waits on |
|---|---|---|---|---|
| 1400–1403 | seams | 1 S, 3 M | Spike, package, collection types and schema, converter adapter (below) | PC-6, PC-7, PC-15–PC-17 |
| 1404–1409 | generate | 1 L, 5 M | Method index and match, assembler, identity, auth and environments, `postman generate`, goldens ([tasks 2](f49-postman-plan-tasks-2-v1.md)) | PC-1–PC-5, PC-8–PC-10 |
| 1410–1413 | push | 1 L, 3 M | API client, merge, `postman push`, fake API and e2e ([tasks 2](f49-postman-plan-tasks-2-v1.md)) | PC-11–PC-14 |
| 1414–1417 | close | 3 S, gate | Docs and the CI guide, wiki notes, names and the real-workspace proof, the gate ([tasks 2](f49-postman-plan-tasks-2-v1.md)) | names page |

**Order** (recommended, pending the maintainer's decisions).
- **Seams**, one lane: 1400 → 1401 → 1402 → 1403.
- **Two lanes from 1403's tip**: generate (1404 → 1405 → 1406 → 1407 → 1408 → 1409); push (1410 from 1402; 1411
  after 1406 has merged, since it matches by the same keys; then 1412 → 1413).
- **Close:** 1414 and 1415 after both lanes; 1416 (needs the maintainer's Postman account); 1417 last.
- **Merging:** generate before push (push reuses the assembler and identity services).

**Estimate** (the estimating-build-progress skill: S about 30 min, M about 1 h, L about 1.75 h, the gate about 1 h,
each with review and a fix round).
- **18 tasks:** 4 S, 12 M (the gate included), 2 L: about 17.5 agent hours of task work.
- **Longest chain:** 1400 → 1401 → 1402 → 1403 → 1404 → 1405 → 1406 → 1411 → 1412 → 1413 → 1416 → 1417 ≈ 12.5 h;
  with the two lanes and the 25% buffer, **about 13–16 agent hours wall clock**.
- **Human steps, separate:** ruling on PC-1 to PC-17 and the names page (about 45 min); creating a Postman API key, a
  test collection and a fork for 1416 (about 20 min); approving the PR.

---

## Seams (1400–1403)

### Task 1400: spike, the pinned converter inside the repo (M)
- **Question.** Does `openapi-to-postmanv2@6.4.6` install under the repo's supply-chain settings, bundle into the CLI,
  and convert deterministically once seeded, as the scratch probe of design §1.3 found?
- **Do.** In a throwaway branch: add the dependency to a scratch package with pnpm (`minimumReleaseAge`,
  `trustPolicy: no-downgrade`, `blockExoticSubdeps`, `allowBuilds`); confirm no install script is needed. Repeat the
  §1.3 probe on the four fixtures with the faker seeded through `assets/json-schema-faker.js`'s `random` option: two
  processes, byte-compare after replacing IDs. Bundle a one-line entry with `apps/cli/tools/bundle-cli.mjs`'s esbuild
  settings; record the size delta and confirm the deep import and the main entry share one faker module in the
  bundle. Time the conversion of the largest fixture spec in `test/fixtures` (Honcho or Spotify if seeded).
- **Pass.** Each answer recorded as a dated note on F49 with the commands and numbers. **Fallback.** If the deep
  import is not one module in the bundle, PC-7 falls to (c) for the conversion only, and the note says so.
- **Files.** None kept but the F49 note. **Commit:** `docs(wiki): F49 converter spike`. **Depends on:** —.
  **Waits on:** PC-7, PC-16, PC-17.

### Task 1401: the `@stainlex/postman` package (S)
- **Files.** `packages/postman/{package.json,tsconfig.json,tsconfig.build.json,src/index.ts,src/postman.module.ts}`
  (`"openapi-to-postmanv2": "6.4.6"`, `"sideEffects": false`); `tools/check-file-placement.mjs` (the
  `*.collection-converter.ts` row); [code conventions amendments](../conventions/code-conventions-amendments-v1.md)
  (a dated amendment for the row); [architecture v2](../architecture-v2.md) (a dated note: the package, its edges,
  its ports); `pnpm-lock.yaml`.
- **Interfaces.** `createPostmanModule(parts: IPostmanModuleParts): IPostmanModule` (empty services for now).
- **Tests.** `it('pins openapi-to-postmanv2 to exactly 6.4.6')` (reads `package.json`); the harness passes.
- **Commit:** `feat(postman): add the @stainlex/postman package (F49)`. **Depends on:** 1400. **Waits on:** PC-15.

### Task 1402: collection types and the v2.1 schema (M)
- **Files.** `packages/postman/src/interfaces/`: `i-postman-collection.ts`, `i-postman-info.ts`,
  `i-postman-folder.ts`, `i-postman-request-item.ts`, `i-postman-request.ts`, `i-postman-url.ts`,
  `i-postman-auth.ts`, `i-postman-variable.ts`, `i-postman-event.ts`, `i-postman-response.ts`,
  `i-postman-environment.ts`, `i-postman-environment-value.ts`, `i-postman-remote-collection.ts`; each field from the
  v2.1 schema (design §1.4), only the fields stainlex reads or writes typed, the rest carried as JSON values.
  `schemas/postman-remote-collection.schema.ts` (`JSONSchemaType<IPostmanRemoteCollection>`, for push's GET).
  `packages/postman/schemas/postman-collection-v2.1.json` (vendored, Apache-2.0, with a `NOTICE` naming
  postmanlabs/schemas and the retrieval date); `src/test-support/collection-schema.spec-support.ts` (Ajv with
  `ajv-draft-04`, dev only).
- **Tests.** `it('accepts a converter output for cards')`; `it('refuses a collection with no info')`.
- **Commit:** `feat(postman): collection v2.1 types and schema (F49)`. **Depends on:** 1401.

### Task 1403: the converter adapter (M)
- **Files.** `ports/collection-converter.port.ts` (`ICollectionConverter.convert(document: JsonValue):
  Promise<IPostmanCollection>`); `services/openapi-to-postman.collection-converter.ts` (dynamic `import()` of the
  converter; `convertV2` with `postmanConverterOptions`; the faker seeded before each call; a promise wrapper);
  `services/seeded.random.ts` (`SeededRandom implements IRandom`); `constants/postman-converter.constant.ts`
  (`postmanConverterOptions`, design §1.2; `postmanFakerSeed`); `exceptions/postman-conversion-failed.exception.ts`.
- **Behaviour.** `result: false` raises `Postman/ConversionFailed` (exit 1) with the converter's reason; a throw is an
  internal fault. One conversion at a time per adapter (a queued promise), since the faker's seed is module state.
- **Tests.** `it('converts the same document to the same bytes apart from IDs')` (two adapters, one process, and a
  `unit-process` spec across two processes); `it('seeds the faker it requires')` (the deep import resolves and its
  `random` option is the seeded one during a conversion); `it('raises Postman/ConversionFailed for an invalid
  document')`.
- **Commit:** `feat(postman): convert with openapi-to-postmanv2, seeded (F49)`. **Depends on:** 1402.
  **Waits on:** PC-6, PC-7.
