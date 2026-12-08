---
title: Phase 2 names page, to confirm (v1) — diagnostic codes, CLI and environment names
version: 1
status: compiled 2026-12-06 at integration tip `4234a064` from the M4–M7 task reports and reviews; awaiting the user's picks
milestone: M4–M7
---

# Phase 2 names page, to confirm (v1)

**Stainlex** is the open-source SDK generator with the full functionality of Stainless and native
`stainless.yml` migration. Its names are suggest-and-confirm
([naming conventions](../conventions/naming-conventions-v1.md)). This is the **close-time pass** over every
name an M4–M7 task report proposed and nobody has confirmed (task 656). The user picks in one sitting; each pick
then moves to the decision log, as on the [M1a page](../phase-1/m1a-names-to-confirm-v1.md).

This page is in four parts, grouped by kind:

| Page | Kind | Names |
|---|---|---|
| This page | Diagnostic and error codes; CLI, script and environment names | 6 + 4 |
| [Public types](phase-2-names-to-confirm-2-v1.md) | Interfaces, fields and profile members; the parity-round types | 9 + 51 |
| [Services and methods](phase-2-names-to-confirm-3-v1.md) | Services, methods and functions; the Go and TypeScript target rounds | 11 + 93 |

The first count in each row is the names the close brief listed (`toNamedReference` is left out, see below); the
second is the names the M7 parity rounds proposed that [the earlier page](names-to-confirm-v1.md) does not yet
hold. Several delta names share a table row, so rows are fewer than names.

## How this page relates to the others

- [Phase 2 names to confirm v1](names-to-confirm-v1.md) (compiled 2026-11-14) holds M4 to M7 up to task 625. It is
  **not repeated here**. Where a name is on both, this page gives the fuller treatment and the earlier row is
  superseded.
- The [overnight decisions](../../06-decisions/overnight-decisions-2026-11-10.md#names-awaiting-the-user-suggest-and-confirm)
  list holds the names ON-1 onward left open; none is repeated.
- The M5 names page (task 520-G, `m5-names-to-confirm-v1.md`) is written on another branch and is not on this
  tip. It is not duplicated here; this page links it from the index once it lands.
- A name a later task removed is left out. `toNamedReference` (task ants5) is the one in the close brief's list
  that is gone: fix round 1 replaced it with `applyComponentNullability`, so there is nothing to confirm.
- Four names live only on an unmerged lane branch (`p2-639-go4`, D113): `isMethodReached`, `isWrittenModel`,
  `nameBeforeClassRename` and `restoreClassClashNames`. They are marked "(branch)". A pick can land before the
  merge, which is cheaper than renaming after it.

## Convention breaks found

The brief asks that a name that breaks a convention says so and that its alternative is the fix. These do. The
row on the page it lives on has the detail; the pick in each row is the alternative.

| Name | Rule broken | Fix | Status |
|---|---|---|---|
| `mapTypesVersions` | `build…` constructs from parts; a bare `map…` is not in the verb table | `buildTypesVersionsPaths` | Applied 2026-12-08 |
| `restoreClassClashNames` | Returns a new model and mutates nothing, so `restore…` reads as `apply…` | `toModelWithDeclaredClassNames` | Applied 2026-12-08 |
| `carryCustomCodeRequirements` | Returns the lines and writes nothing, so `carry…` hides that it only reads | `listCustomCodeRequirements` | Applied 2026-12-08 |
| `checkOwners` | A field that reads as a verb call, and `check` is already the parity check | `ownersByCheck` | Applied 2026-12-08 |
| `IModelDefinition.isMethodReached` | The `owner.field` test: `model.isMethodReached` reads as a method being reached | `isReachedByMethod` | Applied 2026-12-08 |
| `isForcedReached` | Same as `isMethodReached` | `isReachedByForcedModel` | Applied 2026-12-08 |
| `usesFieldPackage` (and `usesTimePackage`) | A boolean must start `is` or `has` | `hasFieldPackageUse` | Applied 2026-12-08 |
| `errorsOnlyWithFile` | A field named for its shape, not verb first | `keepErrorsWithFile` | Applied 2026-12-08 |
| `selectModelWriter`, `computeBaselineSeedKey` | `select…` and `compute…` are not in the verb table | `resolveModelWriter`, `buildBaselineSeedKey` | Applied 2026-12-08 |
| manifest field `unseeded` | A bare adjective is not a name | `unseededBaselines` | Applied 2026-12-08 |
| `ComputedCommitMessageService` | Sits beside `CommitMessageService`, and the two read as one concept | `CommitMessageFromDiffService` | Applied 2026-12-08 |

Nothing else on these pages breaks a convention. Where a name only has a tradeoff, the row says so.

## Diagnostic and error codes

Codes are `Category/Name`, PascalCase both halves, for a diagnostic; an exception code is `camelCase`
([naming conventions, casing](../conventions/naming-conventions-v1.md#casing)). Users see these, so they are
listed first. "Cat." is the catalogue entry in
`packages/diagnostics/src/constants/stainlex-diagnostics.constant.ts`.

| Name | Lives in | Holds or does | Alternatives | Tradeoff |
|---|---|---|---|---|
| `Test/NotWritten` (Note, F35, task 466) | Cat. line 79; raised by `GoExampleTestService` (`go-example-test.service.ts`), code constant `testNotWrittenCode` in `go-test-text.constant.ts` | A target writer leaves out a generated test or test file because no pin lets it derive what the test calls, or a value it needs has none. Go's `client_test.go` and `usage_test.go`, the streaming client tests and an endpoint test whose path argument has no value | `Test/Omitted`; `Test/NotGenerated` | The code family has two verbs for the same act: **Written** (`Unsupported/NotYetWritten`, `Unsupported/BehaviourNotWritten`, this one) and **Omitted** (`Test/ValueOmitted`, `Unsupported/ReadmeBlockOmitted`). `Test/NotWritten` matches the writer vocabulary ("output file", "target writer"); `Test/Omitted` matches its sibling `Test/ValueOmitted` in the same category, so a user filtering `Test/` reads one verb. Not a convention break either way. Recommend keep |
| `Unsupported/ReadmeBlockOmitted` (Note, F34, task 467) | Cat. line 72; raised by `GoBehaviourWarningService` (`go-behaviour-warning.service.ts`, `readmeBlockOmittedCode`); the sections it names are in `go-shared-readme-text.constant.ts` | A README writer leaves out the code examples of sections that call an SDK method, because no pinned README states which method the example calls and writing one would invent it (P1). Names the sections, once per build | `Unsupported/ReadmeExampleOmitted`; `Unsupported/ReadmeSectionNotWritten` | What is left out is the **example**, not the block: the section stays and its prose is written. `Block` is also the README plan's word for a whole section, so the code says more than it does. `ReadmeExampleOmitted` is exact; keeping `Block` costs nothing if the user reads it as "block of code". The `Unsupported/` category otherwise holds Stainless keys stainlex cannot honour; this is stainlex-only, which the catalogue already allows (`Unsupported/NotYetWritten`) |
| `Test/ValueOmitted`, reused by Go (Warning, F35, task 466) | Cat. line 78; Go raises it through `IGoTestOmission` (`i-go-test-omission.ts`) and `testValueOmittedCode` | Go raises the existing code, with its F35 meaning, for an example value a Go test cannot write: the nearest optional holder is left out, or the test is skipped with the reason | A separate Go code `Test/GoValueOmitted`; per-target codes in general | **The user confirms the reuse, not a new name.** One code per concept keeps the catalogue small and a filter on `Test/ValueOmitted` finds Python's and Go's alike; the target is in the finding's location. A per-target code multiplies the catalogue by three for no change in what the user does. Recommend reuse |
| `Action/CommitMessageNotComputed` (Note or Warning, F40, F38 task) | Cat. line 127; raised in `apps/action/src/services/build-mode.service.ts`, fix text in `build-mode.constant.ts` | `build` could not compute its commit message from the SDK model diff, so each generated commit carries the fixed `chore: update generated SDK` and the release type may be understated. Warning when the parent side of the diff does not build, Note otherwise (a first commit has no parent) | `Action/CommitMessageNotDerived`; `Action/CommitMessageFallbackUsed` | F38 says the message is "derived from the SDK model diff", so `NotDerived` follows the spec; `NotComputed` follows `ComputedCommitMessageService` and the report. Pick this with the service ([services page](phase-2-names-to-confirm-3-v1.md)), so code and class say the same word. `NotX` matches `Action/PreviewCommentNotPosted`. Not to be confused with `Action/CommitMessageUnreadable`, a different case (a message that cannot be read). One code carries two severities; the catalogue allows it |
| `buildBaseMissing` (exit 2), `BuildBaseMissingException` | `apps/action/src/exceptions/build-base-missing.exception.ts` | Build mode needs the checkout's first parent to diff from, and a shallow clone of depth 1 (the `actions/checkout` default) does not have it. Nothing is committed; the message names `fetch-depth: 2` and a `GIT_DEPTH` of at least 2 for GitLab CI | `firstParentMissing`; `commitBaseMissing` | Mirrors its sibling `mergeBaseMissing` and the `build…`/`merge…` family (`buildSettingMissing`, `mergeSettingMissing`), where the mode prefix says which mode refused. `firstParentMissing` says what is absent but loses that mode prefix, and merge mode would need its own. On a function `build…` would mean "constructs"; on an exception code the family reading wins. Recommend keep |
| `targetSelectionInvalid` (exit 2), `TargetSelectionInvalidException` (D110) | `packages/core/src/exceptions/target-selection-invalid.exception.ts` | `build --target <t>` names a target the config does not list, lists with `skip: true`, or that stainlex has no writer for. Raised once the config is read, before anything is built or committed. Stainlex's own rule (Stainless documents no local target selection; UNCONFIRMED) | `targetNotSelectable` (the earlier page's alternative); `targetNotBuildable` | `Invalid` is the family word (`actionInputInvalid`). `NotSelectable` names the cause (the user cannot select it) rather than the verdict, but breaks the `…Invalid`/`…Missing`/`…Refused` family the other exceptions share. Recommend keep. Already on the earlier page; the row there is superseded |

## CLI, script and environment names

| Name | Lives in | Holds or does | Alternatives | Tradeoff |
|---|---|---|---|---|
| `STAINLEX_MATRIX_GO_SURFACE` (values `v1`, `v2`) | `tools/check-matrix.mjs` (`goLeg`); read by the Go runtime-matrix spec | Which Go SDK surface a matrix cell runs on, beside `STAINLEX_MATRIX_GO` (the Go version). Set by `check:matrix`, never by hand | `STAINLEX_MATRIX_GO_SDK`; `STAINLEX_MATRIX_GO_EDITION` | Follows the family (`STAINLEX_MATRIX_GO`, `STAINLEX_MATRIX_NODE<major>`). `Surface` is the word the Go target and the M5 design use for v1 versus v2; `Edition` is the word the conformance fixtures use (`fixtureEditions`), so it would collide. Env names are exempt from camelCase. Recommend keep. Already on the earlier page; superseded |
| `pnpm seed:baseline-tests`, `tools/seed-baseline-tests.mjs`, `tools/seeds/typescript-baseline-tests.json` (task seed-baseline) | `package.json`, `tools/` | Installs and seeds the TypeScript baseline SDKs' own test dependencies offline, so the parity proof can run each baseline's tests. Sibling of `seed:pyright` | `pnpm seed:baselines`; `pnpm seed:typescript-baselines` | Names the three files as one family, as `seed:pyright` does. `baseline-tests` says what is seeded (the dependencies for the baselines' tests) but not which language; the JSON file does, the script does not. Add the language only if Python or Go baselines later need their own seed |
| `baseline-tests` action input and outputs (task ts-suite-route), `custom-code.json` | `apps/action` input list; `test/parity` fixtures | The preview run may be told to run the baseline's own test suite against the new SDK; the parity fixtures list their custom-code directories in `custom-code.json` | `baseline-test-run`; `custom-code-directories.json` | Action inputs are kebab-case nouns (`make-comment`); this is a noun phrase and fine. `custom-code.json` is shorter than its field `customCodeDirectories`; matching them removes a lookup. Not a convention break |
