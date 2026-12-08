---
title: Parity report (v2) — the M7 parity proof across TypeScript, Python and Go
version: 2
status: measured at 2061e0cf (2026-12-06); final numbers re-read at task 657 after the pending merges
milestone: M7
---

# Parity report v2

This is the M7 close of the parity proof for **stainlex** (task 655). It continues the
[M3 parity report v1](../phase-1/m3-parity-report-v1.md), which measured one TypeScript surface (Anthropic 0.85.0)
against a derived config. v2 covers all three languages, every fixture, and what M7 settled. The method is in
[output parity](../../04-migration/output-parity.md) and the dated acceptance notes in
[output parity, 2](../../04-migration/output-parity-2.md). The plan is the
[M7 close plan](m7-close-plan-v1.md) task 655.

## 0. How to read the numbers

- **Counts are measured on the base `2061e0cf`** (the local integration tip), read from
  `test/parity/{typescript,python,go}-parity-expectations.ts`. A spec pins each, so a count that moves fails until
  the file is updated. Differences are written `[check 1, check 2, check 3]`, failures per check.
- **Pending changes are listed apart, in section 5** (*in flight, pending merge*), each with its branch. **No
  pending number is a current number.** Task 657 re-reads every count after the merges.
- **Labels** (M7 design §3.4): *derived config* (tier B: the spec is hash-verified, the config is stainlex's own),
  *real* (the pinned real spec and config, tier A), *constructed* (a layout stainlex builds because the pin carries
  none: G0, `main`), *synthetic* (the committed spec patches and overlay of the regenerations).
- **Tiers.** A: spec and config hash-verified, counts toward "at least 3 per language". B: derived config, counts
  on check 1 only. C: date-paired, checks 1 and 2, no wire check (D103). D and surface-only rows run no check.
- **Owners.** Phase 3 (D107 refused by a later-phase key; D108 hypeman wire equality; D109 lumaai check 2;
  D111 anthropic-ts check 1; D112 anthropic-go). A fix round owner is "M7 parity fix rounds" (task 639).
  D111 to D113 are user decisions of 2026-12-06 that the phase 2 decision log records on branches not yet merged
  (section 5).

## 1. TypeScript

| Fixture | Tier, label | Verdict at 2061e0cf | Check statuses (1, 2, 3) | Owner |
|---|---|---|---|---|
| hypeman-ts `22f83f9d` | A, real | **[0, 80, 1]** | passes, fails, fails | Check 3's one row (the baseline's mock tests send no request, H6): phase 3 (D108). Check 2's 80: M7 parity fix rounds |
| anthropic-sdk-typescript 0.85.0 | B, derived config | **[41, 1963, 0]** | fails, fails, not run | M7 parity fix rounds (round 5 in flight, section 5) |
| isaacus-typescript `3c85fd30` | A, real | build refused: 5 `Config/NotYetHonoured` | none run | Phase 3 (D107) |
| grid-js-sdk `f876a478` | A, real | build refused: 2 `Config/NotYetHonoured`, 1 `Pagination/MissingProperty`, 45 `Unsupported/NotYetWritten` | none run | Phase 3 (D107) |

**Fix rows and the rounds that closed them** (details in the expectation file's JSDoc and the task reports):

| Round | What closed | Moved |
|---|---|---|
| 1 (task 636) | Runtime matches AN 0.85.0's internals the baselines' tests exercise (H1, A3); a `required: true` body keeps its params argument required | hypeman check 1 −8, check 2 −4; anthropic check 1 −9 |
| 2 (2026-12-05) | `internal/qs` vendored for an SDK with a non-primitive query parameter (trigger UNCONFIRMED); `typeof globalThis` read as AN does, so `@types/node` 20 compiles | hypeman check 1 to 0 (377 passed, 81 skipped); check 3 runs, finds H6 |
| 4 (task 639) | Client hook parameter names; camelCase path-parameter initialisms (`snapshotID`) | hypeman check 2 140 to 124; anthropic 1897 to 1889 |
| 4b (task 639) | One environment writes no `environment` option; one security scheme no per-scheme helper; no pagination writes no `getAPIList` or page machinery; a model named like its resource class keeps its name; no `Base<Client>` without `enable_treeshaking` | hypeman check 2 124 to 80; anthropic 1889 to 1963 (76 rows of AN's older `BaseAnthropic` split, now recorded as measured version differences, plus `apiKeyAuth`) |

hypeman-ts's check 2 rows left are listed with evidence in `typescript-output-observed-2.md` (rows H-M7 3 to 17).
The pinned-tree adoption refusal went 142 to 126 with the TypeScript check 2 merge (task 643's observation).

## 2. Python

| Fixture | Tier, label | Verdict at 2061e0cf | Check statuses (1, 2, 3) | Owner |
|---|---|---|---|---|
| lumaai-python `6360134a` | A, real | **[0, 10, 0]** | passes, fails, passes | **F22 acceptance 3 closed under D109** (check 2's 10 rows a measured runtime-version difference); phase 3 re-check |
| onebusaway-python 1.31.0 | C, real | **[4, 36, 0]** | fails, fails, not run (tier C) | Fix round 481-T (in flight, section 5) |
| anthropic-sdk-python 0.90.0 | B, derived config | **[48, 1102, 0]** | fails, fails, not run | M7 parity fix rounds |
| isaacus-python `12b6674c` | A, real | build refused: 4 `Config/NotYetHonoured` | none run | Phase 3 (D107) |
| honcho-python-core `9be4f056` | A, real (fetch-only config) | build refused: 3 `Config/NotYetHonoured`, 10 `Unsupported/NotYetWritten` | none run | Phase 3 (D107) |

**Rounds.**
- **Round 1 (task 636):** keyword path parameters written; honcho's refusals 29 to 10, then 10 to 10 when query plus
  body together was written and two methods refused as a body sent whole (task py-writer-gaps).
- **Round 2 (task 637):** check 1's compile step judges only the baseline's tests, so lumaai's check 1 and check 3
  pass; the package root's rows go (anthropic check 2 1103 to 1100, onebusaway 55 to 52, lumaai 39 to 36).
- **Round 3 (task 638):** the nine `*Error#request_id` rows, `RequestOptions#security`, nested class names and
  `types.References` rows go (lumaai 36 to 10, onebusaway 52 to 36). A compile step repeated against the baseline
  itself makes `tests/conftest.py` `failingOnBaseline` (anthropic check 1 57 to 48).
- **Task 641 and py-adopt** found the lumaai `_version.py` marker bug (section 4).

lumaai's 10 rows are additive optional keyword arguments (client `post`, `put`, `patch`, `delete` `content`;
`Stream` and `AsyncStream` `options`) that the pinned anthropic-sdk-python changelog dates to 0.76.0 and 0.84.0, after
lumaai 1.18.2. D109 limits itself to the parity verdict: a real adoption of the pinned tree still refuses
(`Adoption/PublicSurfaceDrift`). onebusaway's four check 1 rows are the acronym type names (`RouteIDs…`,
`StopIDs…`), UNCONFIRMED in the F22 surface notes.

## 3. Go

| Fixture | Tier, label | Verdict at 2061e0cf | Check statuses (1, 2, 3) | Owner |
|---|---|---|---|---|
| hypeman-go 0.21.0 | A, real | **[0, 11, 1]** | passes, fails, fails | Check 3's one row (empty baseline recording): phase 3 (D108). Check 2's 11: F23 (M5), parity fix rounds |
| onebusaway-go 1.16.0 | C, real | **[0, 7, 0]** | passes, fails, not run (tier C) | Phase 3: a measured runtime-generation difference |
| anthropic-sdk-go 1.31.0 | B, derived config | build refuses: 91 `Unsupported/NotYetWritten` | none run | F23 (M5) at this tip; D112 re-owns it to phase 3 (section 5) |

**Rounds.**
- **Round 1, parts A, B, B2, B3, B3-v1 (task 636):** formats and maps, v2 inline objects, sub-resources, response
  structs, v1 `shared/shared.go`. Hypeman 104 to 4 and OneBusAway 60 to 0 `Unsupported/NotYetWritten`; OneBusAway builds.
- **Round 3 (task 638):** a `failingOnBaseline` test (`go vet`: "struct field JSON repeats json tag") and the plural
  `ids` word written whole (`RouteIDs`): OneBusAway check 1 passes, check 2 101 to 7.
- **Round 4 (task 639):** B5 body shapes, so hypeman-go builds for the first time (4 to 0 refusals); B4 headers
  (anthropic 150 to 91); 4b custom code (`lib/` laid over, as TypeScript does, P5), casing (`CPUs`, `MemoryMB`),
  whole bodies, unconfigured streams (check 2 104 to 14); 4c carries the baseline's `go.mod` lines, so check 1 passes
  and check 3 runs (its one row is the empty baseline recording, D108); merged after TS 4b, check 2 is 11.
- **The seven OneBusAway rows** are one cause: every pinned v1 runtime spells the empty interface `interface{}` in
  the client's request methods and `option.WithJSONSet`, every v2 runtime `any`. The split follows the runtime
  generation, not the release date. The expectation file holds the citations.

## 4. The M7 items the plan lists

**Per fixture and per check: tier, result, label.** Sections 1 to 3. The per-difference detail is in
`test/parity/results/<language>/<fixture>/`.

**Demotions from the tier C probe: none (probe run 2026-12-06).** `probePairing` (task 632) compares the endpoint
count and the `resource.method` set of stainlex's `api.md` with R0's and demotes a mismatch before any check runs.
Until 2026-12-06 no caller read the two `api.md` files into its input, so the probe had never run on a real fixture
(tasks 634 and 635 record "the pairing probe did not run"). It runs now: `PreviewParityRun` reads the baseline's
`api.md` and the one the writer wrote, through `readPairingSurface`, and writes `pairing-probe.json` beside the
parity result. Both tier C fixtures pair: onebusaway-python-1.31.0 and onebusaway-go-1.16.0 each have 30 endpoints
in each `api.md`, and the `resource.method` sets are equal (Python `agencies_with_coverage.list` form, Go
`AgenciesWithCoverage.List` form). Neither is demoted, so both keep tier C and their checks 1 and 2, and the tier
column is unchanged. What the probe does not show: the date pairing of both stays UNCONFIRMED, as the endpoint count
and method set equal at the pin say nothing about which commit the config was written against.

**Qualifying counts against "at least 3" (tier A rows that reach zero failures on all three checks).** Tier B counts
on check 1 only, and only at zero (M7 design §3.4).

| Language | Tier A fixtures present | Qualifying at zero failures | Shortfall |
|---|---|---|---|
| TypeScript | 3 (hypeman-ts, isaacus, grid) | **0** | 3. isaacus and grid are refused (D107); hypeman-ts is `[0, 80, 1]` |
| Python | 3 (isaacus, honcho, lumaai) | **0** (lumaai closes F22 acceptance 3 by D109's ruling, not by zero) | 3. Phase 3 holds isaacus and honcho |
| Go | 1 (hypeman-go) | **0** | Fixtures 2 short (**ON-12**: no other Go SDK reaches both hashes; knock is tier D); the one fixture is `[0, 11, 1]` |

Success criterion 1 (metric M4) is **not met and not claimed**. The tier A rule's one exception is D109.

**The 1021 config-input rows (task 640).** Not closeable on Anthropic: Stainless publishes no Anthropic config. The 13
config-input rules ran per rule on hypeman-ts's real config
([M3 parity report](../phase-1/m3-parity-report-v1.md) §10): `undeclared-component-nested-types`,
`undeclared-component-holders` and `multi-cause-difference` match 0 rows (closed on one pin); `auth-headers` (1),
`derived-environments` (1) and `api-md-name-without-component` (2) match fix rows, recorded in
`config-input-fix-rows.ts`; seven rules name something only Anthropic has and are not applicable, so they stay
owned by phase 3 as a re-check. The pass condition (each rule at 0) is **not met**. The Anthropic Python (1102) and Go
(refused) rows are counted, not claimed.

*Note (2026-12-06, H5): the pass condition is met on the rules a real config can trigger.* By user decision of
2026-12-06 (closing triage B-9a), the condition is judged only on the rules a real config can trigger. The seven rules
that name what only Anthropic has are re-owned to phase 3, because only Anthropic's private config can trigger them
(`notApplicableConfigInputRules` in `test/parity/config-input-rules.ts`). The `auth-headers` and
`derived-environments` fix rows were already cleared by the fix rounds. H5 clears the last fix row,
`api-md-name-without-component` on hypeman-ts (`InstanceLogsResponse`): the TypeScript writer now streams a
`text/event-stream` response with no `streaming` block, as hypeman-ts does (`src/resources/instances/instances.ts:128-139,790`,
`api.md:48,58@22f83f9d`; [observed H-M7 5 and 18](../../03-stainless-reference/typescript-output-observed-2.md)).
`config-input-fix-rows.ts` is now empty, and `config-input-rules.spec.ts` holds every other rule at 0 rows on
hypeman-ts. hypeman-ts moves from `[0, 79, 1]` to `[0, 73, 1]`, and its pinned-tree adoption refusal from 81 to 75
`Adoption/PublicSurfaceDrift`; anthropic-ts and every Python and Go verdict do not move.

**The D15 table (task 643): inconclusive.** (2026-12-06: hypeman-go and lumaai regenerate 6 times each with no
conflict; the table below is unchanged.) Only hypeman-ts conflicts, in 1 of 10 regenerations,
on one path (`src/resources/images.ts`: README 0, lib 0, examples 0, scripts 0, other 1). That conflict is
constructed by design (the overlay's generated-line edit meets patch 09), so it says nothing about where real
customers' edits fall. Every other adoption row is `notMeasured` for task 641's reasons. Below 5 conflicted paths, the
verdict is thin, so **no note goes to F34 or F37**. Data: `test/parity/results/d15-conflicts.json` (git-ignored,
deterministic).

**The M5 regenerations (tasks 641, py-adopt, py-writer-gaps).**

| Fixture | Adopted, label | 10 regenerations | Custom lines lost | Conflicts to PRs |
|---|---|---|---|---|
| hypeman-ts | Yes, constructed G0 (a real adoption of the pinned tree refuses: 142 `Adoption/PublicSurfaceDrift`, 126 after the TS merge); synthetic patches | 10 of 10 | **0** | 1 to 1 (patch 09), merged keeping the custom side, landed by the next build |
| lumaai-python | Yes, constructed layout (pairing by hash; whether the pin lies on the public `generated` or `next` is UNCONFIRMED) | **6 of 10** (7 to 10: a scalar header parameter that no pin shows stays refused) | 0 on 1 to 6 | 0, patch 09 not reached |
| hypeman-go (2026-12-06, task go-regens) | Yes, constructed G0 (a real adoption of the pinned tree refuses: 47 `Adoption/PublicSurfaceDrift`, 45 of them the pin's custom `lib/`); synthetic patches | **6 of 10** (7 to 10: the Go writer refuses the synthetic header parameter, F23) | 0 on 1 to 6 | 0, patch 09 not reached; every pick landed unvetted (`Repo/MergeVetAlreadyFailing`: go's offline missing-module message is not classed as environment) |
| onebusaway-python, onebusaway-go | No | Not run | n/a | Their pins hold no release-please files |
| isaacus (both), grid, honcho | No | Not run | n/a | Phase 3 (D107) |

F46's criterion "adoption and 10 regenerations on Python and Go fixtures" is therefore **not met**: Python 6 of 10 on
one fixture, Go 6 of 10 on one fixture (updated 2026-12-06, task go-regens; both stop at synthetic patch 07's header).

**Note (2026-12-08): both now 10 of 10.** By the user decision of 2026-12-06 (M7 close triage B-6), lumaai (task
patch07) and hypeman-go (task go-regens round 2) take an optional boolean query flag in place of the shared patch 07's
scalar header, which no Python or Go pin shows; that refusal stays, owned by phase 3. Each now builds 10 of 10 with 0
custom lines lost, and patch 09's conflict opens one PR that is merged and landed (D15 `thin` on all three fixtures).
After the Go merge-vet fix (`530de485`), hypeman-go's picks raise `Repo/MergeVetEnvironment`
(missing `go.sum` entries for tidwall/gjson and sjson) but still land unvetted as `Repo/MergeVetAlreadyFailing`, as hypeman-ts's do. After the go-vet-next fix (2026-12-08) `next` fails only on
offline-environment errors, which the G2 rule counts as already failing; that is phase 3 (D125).
The criterion is met on one fixture per language; the rows above are left as measured.

**The release continuation.**
- hypeman-ts (task 642, constructed `main` at v0.2.2): a lone adoption commit and a `fix` give `release: 0.2.3`, `feat`
  0.3.0, `feat!` before 1.0 stays 0.3.0; merge tags v0.3.0 with one release; a person's `release: 1.0.0` retitle gives
  1.0.0, then 1.0.1, 1.1.0, 2.0.0. Manifest and `package.json` equal the PR version at every stage.
- lumaai-python from 1.18.2 (task luma-release, `versioning: prerelease`): adoption alone and `fix` give 1.18.3, `feat`
  1.19.0, `feat!` 2.0.0; merge tags v2.0.0, prerelease flag false. **Bug found and fixed:** the Python writer wrote
  `_version.py` without the `x-release-please-version` marker.
- Success criterion 7 against the fakes (task 644): hypeman-ts to `@onkernel/hypeman` 0.2.3 on the npm fake, lumaai to
  1.18.3 on the PyPI fake (a `uv` shim, labelled), the Go leg a labelled closest path (hypeman-go `v0.21.1`, constructed
  tag, `go mod download` through a local proxy), since task 472 blocks the full Go path. A sentinel finds no egress.
  Both versions are patches because build mode commits the spec change as `chore`, a recorded bug (section 5).
  **Update (2026-12-06, task go-regens):** with build mode's computed commit messages merged, the npm and PyPI legs
  release minors (0.3.0, 1.19.0). The Go leg is now the full path: adopted hypeman-go through the `build` mode and
  `release: 0.22.0` to the tag, whose clone `go mod download` resolves as `v0.22.0` through the Go proxy fake (4/4).
- hypeman-go from 0.21.0 (task go-regens): adoption alone and `fix` give 0.21.1, `feat` and `feat!` 0.22.0; merge tags
  v0.22.0; then 0.22.1, the person's 1.0.0, 1.0.1, 1.1.0, 2.0.0. Manifest and `internal/version.go` equal the PR
  version at every stage.

## 5. In flight, pending merge

None of these is in the numbers above.

| Change | Branch | Moves |
|---|---|---|
| TypeScript fix round 5 | `p2-anthropic-ts5` (`011ce47b`, fixes through `d3f23b29`) | hypeman-ts `[0, 80, 1]` to `[0, 79, 1]`; anthropic-ts `[41, 1963, 0]` to `[39, 1960, 0]`. Its 39 check 1 rows are owned by phase 3 under D111 (28 hand edits inside generated files and their follow-ons, 8 private-config names, 3 `nock`, which is not seeded) |
| Task 481-T, Python-local initialisms | `p2-481t` (`e03ca529`, `0bfb502b`, `5697264f`) | onebusaway-python `[4, 36, 0]` to `[0, 0, 0]`; TypeScript output byte-identical over 33 fixtures |
| Go round 4d | `p2-639-go4` (`3f47e708` to `ad69a347`) | hypeman-go `[0, 11, 1]` to `[0, 8, 1]` (`SnapshotSchedule` kept as H shows), then to `[0, 0, 1]` under D113, which omits the 8 declared models no method reaches (`BuildPolicy`, `PortMapping`, their enums) |
| D111, D112, D113 | decision log entries on the branches above | D111 re-owns anthropic-ts check 1; D112 re-owns anthropic-go's 91 refusals to phase 3 (hand edits in generated files block check 1 even if written); D113 is the unreached-model omission |
| Build-mode commit messages | `p2-build-mode-messages` (`287d8c73`, `03f11c5a`) | The spec-change-as-`chore` bug in section 4's release versions; 644's numbers become 0.3.0 and 1.19.0 on merge |

After these merge, task 657 re-reads the expectation files. The expected state is hypeman-ts `[0, 79, 1]`,
onebusaway-python `[0, 0, 0]`, hypeman-go `[0, 0, 1]`, and unchanged lumaai, onebusaway-go and anthropic-py. That is
an expectation, not a result.

*Note (2026-12-08, task 657): the counts re-read.* At `566c6af6` the expectation files give hypeman-ts `[0, 73, 1]`
(H5 and D124), anthropic-ts `[39, 1960, 0]`, onebusaway-python `[0, 0, 0]`, hypeman-go `[0, 0, 1]` and anthropic-go
81 refusals; lumaai, onebusaway-go and anthropic-py are unchanged. The tables above are left as measured at
`2061e0cf`. The current table is in the [M7 proof](m7-design-notes-v1.md).
