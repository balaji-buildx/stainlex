---
title: Breaking-change detection workflows observed in public Stainless SDKs (v1)
sources:
  - https://github.com/anthropics/anthropic-sdk-typescript/tree/43686025cc44432f41a957a7738484a9c492d5e1
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
  - https://github.com/openai/openai-python/tree/5e36cd326fa2ebe00260386e7a27fe1c8c02d4fd
  - https://github.com/openai/openai-python/commit/72e0ad60f0a6cb2c7d39651c7217b3dd1e86315b
retrieved: 2026-11-10
---

# Breaking-change detection workflows observed in public Stainless SDKs (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless. Stainless-generated repositories
ship a CI job that detects breaking changes in a pull request. This page records the shape of that job in four
public SDKs, so stainlex's own job (M6 task 545) can be written against evidence. Everything is paraphrased. Short
identifiers (file names, step names, commands) are quoted as they appear. Nothing read was executed.

Read under decision D97 (pinned, read-only `gh api` reads) on 2026-11-10. This is task 531 of the
[M6 surface plan](../07-implementation/phase-2/m6-surface-plan-v1.md). The page is versioned (`-v1`); a later recon
adds a `-v2`, never an overwrite.

**Citation form.** `repo path:line@sha7`: the repository short name, the path, the line, and the first seven
characters of the commit read. The four commits, from the [reference SDKs](reference-sdks-v1.md) page:

| Short name | Tag | Commit read |
|---|---|---|
| `an-ts` (anthropic-sdk-typescript) | `sdk-v0.85.0` | `4368602` |
| `an-py` (anthropic-sdk-python) | `v0.90.0` | `40155da` |
| `an-go` (anthropic-sdk-go) | `v1.31.0` | `80df704` |
| `oa-py` (openai-python) | `v2.53.0` | `5e36cd3` |

`oa-py` is read at v2.53.0 (ON-10), not at the v2.54.0 that `test/reference/openai-python-2.54.0/` pins. The
v2.54.0 files carry a human-relabelled Castiron banner on otherwise identical content.

## 1. Provenance of each file

The rule is Appendix A of the [phase 2 plan](../07-implementation/phase-2-plan-v1.md): a file counts as Stainless
evidence when it carries the generated-file banner, or when its lines arrived in a `stainless-app[bot]` codegen
commit (found with `git log` on the path), and the release is from before any generator switch. Castiron never
counts. A commit author alone is weak: Stainless re-commits human patches as the bot.

The workflow and script files are shell and YAML, which carry no banner, so provenance here rests on history. The
histories were read with the commits API, filtered by path, up to each pinned commit.

| File | Pin | History up to the pin | Verdict |
|---|---|---|---|
| `an-py .github/workflows/detect-breaking-changes.yml` | `40155da` | Seven commits, all authored by the bot: `6d23a22` (2025-06-25, added), `e731375`, `8871657`, `670ccf6`, `a627e88`, `9c485f6`, `38437c6` (2026-02-26). `670ccf6` is bot-authored and bot-committed. | Stainless evidence |
| `an-py scripts/detect-breaking-changes` | `40155da` | One commit, `6d23a22`, bot. | Stainless evidence |
| `an-py scripts/detect-breaking-changes.py` | `40155da` | One commit, `670ccf6`, bot (2025-08-19). | Stainless evidence |
| `an-go .github/workflows/detect-breaking-changes.yml` | `80df704` | `83d985a` (added), `f032e99`, `8473bdd`, all bot. | Stainless evidence |
| `an-go scripts/detect-breaking-changes` | `80df704` | `83d985a`, `5660b52` (bot, "adding support for agent skills"). | Stainless evidence |
| `an-ts scripts/detect-breaking-changes` | `4368602` | `d60a144` (2025-07-16) and `70099a0` (2025-10-16), both bot-authored; the committer of both is a human, which is how this repository records bot work. | Stainless evidence, with that committer caveat |
| `an-ts .github/workflows/detect-breaking-changes.yml` | `4368602` | The file is one added blob in the squashed release commit `7b4849b` (`chore: release main (#860)`, many co-authors). Its origin is the bot-authored commit `b181568` (2026-01-05, "add breaking change detection workflow"), on a branch that diverges from the pin. At `b181568` the file is identical to the pin except line 18, where the checkout action is `@v4` there and `@v6` at the pin. | Stainless evidence, except the checkout line, which arrived in a release squash: UNCONFIRMED |
| `oa-py` workflow, bash script and pyright config | `5e36cd3` | Human commits after the bot's `72e0ad6` (2025-08-19): `8be9907` (apcha-oai, 2026-01-24, "fix breaking change detection with deprecations"), `74b1e6f`, `58184ad`, `cbdc98b`, `24b7cd1`, `875a5c2` (2026-08-03, merge-queue support). The pyright config has only the human commit `8be9907`. | See the UNCONFIRMED section |
| `oa-py scripts/detect-breaking-changes.py` | `5e36cd3` | Only `72e0ad6`, bot. Identical to the anthropic-sdk-python script except the package name (checked with a diff). | Stainless evidence |
| Test files used below | each pin | Each opens with the generated-file banner: `an-ts tests/api-resources/models.test.ts:1@4368602`, `an-py tests/api_resources/test_models.py:1@40155da`, `an-go model_test.go:1@80df704`, `oa-py tests/api_resources/test_models.py:1@5e36cd3`. | Stainless evidence |

The origin commit `oa-py 72e0ad6` is also read as evidence: it is bot-authored, from before the Castiron switch, and
it touched `.stats.yml`, which marks a codegen commit. See section 7.

## 2. The workflow, as the four SDKs have it

All four files have the same file name, `.github/workflows/detect-breaking-changes.yml`, and the same workflow
name, `CI`, which is also the name of `ci.yml`. The Anthropic three are the same file with one language-specific
setup step.

**Triggers.** A pull request into `main` or `next`: `an-py .github/workflows/detect-breaking-changes.yml:2-6@40155da`,
`an-ts ...:2-6@4368602`, `an-go ...:2-6@80df704`. No push, schedule or manual trigger.

**Job.** One job, `detect_breaking_changes`, display name `detect-breaking-changes`, on `ubuntu-latest`, guarded by
a repository check so forks do not run it (`an-py ...:9-12@40155da`).

**Steps, in order, for the Anthropic SDKs.**

1. **Calculate fetch-depth.** Writes the pull request's commit count plus one into the `FETCH_DEPTH` environment
   variable (`an-py ...:14-16@40155da`). The extra commit is the base.
2. **Checkout**, with that depth, so the base commit of the pull request exists in the clone (`an-py ...:18-21@40155da`).
3. **Language setup and dependency install.**
   - TypeScript: Node 20, then `yarn install` (`an-ts ...:23-29@4368602`).
   - Python: `uv` pinned to version 0.10.2, then `uv sync --all-extras` (`an-py ...:23-28@40155da`).
   - Go: Go from the version in `go.mod`, with no separate install step (`an-go ...:23-26@80df704`).
4. **Detect removed symbols** (Python only). Runs `scripts/detect-breaking-changes.py` with the base SHA
   (`an-py ...:29-31@40155da`). See section 4.
5. **Detect breaking changes** (all). First tries to check out the base commit's copy of
   `./scripts/detect-breaking-changes`, and ignores failure when the script did not exist there. Then runs the
   script with the base SHA as its one argument (`an-py ...:33-38@40155da`, `an-ts ...:31-36@4368602`,
   `an-go ...:28-32@80df704`). The comment in the file says why: so a PR that deletes entire files and their tests
   is still caught.

**Baseline ref.** The pull request's base SHA, `github.event.pull_request.base.sha` (`an-py ...:31,37@40155da`). It
is not a tag and not the latest release.

**Action references.** Recorded as read on 2026-11-10. Tags are mutable and the files carry no SHA, so none is
given here; resolving a tag to a SHA would be a fresh network read outside the pin and was not done.

| SDK | Action | Reference in the file |
|---|---|---|
| an-py | `actions/checkout` | tag `v6` (`:18@40155da`) |
| an-py | `astral-sh/setup-uv` | tag `v5`, with `uv` version `0.10.2` (`:24-26@40155da`) |
| an-ts | `actions/checkout` | tag `v6` (`:18@4368602`); line UNCONFIRMED, see section 1 |
| an-ts | `actions/setup-node` | tag `v3`, Node `20` (`:24-26@4368602`) |
| an-go | `actions/checkout` | tag `v6` (`:18@80df704`) |
| an-go | `actions/setup-go` | tag `v5`, `go-version-file: ./go.mod` (`:24-26@80df704`) |

## 3. The check script

All three Anthropic scripts are `scripts/detect-breaking-changes`, bash, with `set -e`, and they do the same three
things (`an-py scripts/detect-breaking-changes:5-24@40155da`).

1. Move to the repository root.
2. Check out, from the base commit given as `$1`, a fixed list of public-API test paths into the working tree,
   one `git checkout "$1" -- <path>` per path, each failure ignored. The current SDK's source stays in place.
3. Run `./scripts/lint`. The comment in the file states the idea: do not run the old tests, use the linter to see
   whether an older test still compiles against the new SDK. The tests are never executed.

So the whole check is "old tests plus new SDK must still type-check". A removed or renamed method, or a changed
required parameter, makes an old test fail the lint. A removed test file is restored by the checkout, so deleting
tests does not hide a break.

**What `scripts/lint` runs, per language** (these steps decide what the old tests are checked by):

| Language | `scripts/lint` steps | Cite |
|---|---|---|
| TypeScript | eslint, `scripts/build`, `tsc` (its `tsconfig.json` includes `src`, `tests` and `examples`), Are The Types Wrong, publint | `an-ts scripts/lint:7-21@4368602`, `an-ts tsconfig.json:2@4368602` |
| Python | ruff, pyright, mypy, then an import check. pyright is strict and excludes only a few paths, so tests are in scope. mypy excludes `tests/.*`, so the type check on old tests is pyright's. | `an-py scripts/lint:12-22@40155da`, `an-py pyproject.toml:146-166,177@40155da` |
| Go | `go build ./...`, then `go test -run=^$ ./...` (compiles every test, runs none), then the examples build | `an-go scripts/lint:7-14@80df704` |

**Paths restored from the base, per language.**

- **TypeScript.** Eleven test files under `tests/api-resources/` (completions, messages, message batches, models, and
  the beta equivalents including files, skills and skill versions) plus `tests/index.test.ts`
  (`an-ts scripts/detect-breaking-changes:9-22@4368602`). One listed path, `tests/api-resources/beta/beta.test.ts`,
  does not exist at the pin; the ignored failure absorbs it. The two hand-named stream tests in the same folder,
  `BetaMessageStream.test.ts` and `MessageStream.test.ts`, are not listed.
- **Python.** The folder `tests/api_resources` as a whole, plus `tests/test_client.py`, `tests/test_response.py`
  and `tests/test_legacy_response.py` (`an-py scripts/detect-breaking-changes:9-14@40155da`).
- **Go.** Fourteen root-level test files, one per resource, plus the client, usage and two pagination tests
  (`an-go scripts/detect-breaking-changes:9-24@80df704`). The two hand-written helper tests, `messageutil_test.go`
  and `schemautil_test.go`, are not listed.

The list is per SDK and spelled out by hand in each script. Whether Stainless regenerates it from the config when
resources change is UNCONFIRMED: the history shows the Go and TypeScript scripts changing in the bot commit
"adding support for agent skills" (`70099a0`, `5660b52`), which fits regeneration, but the generator was not
observed.

## 4. The Python symbol check

Python has a second detector, a script that compares public symbols. It loads the current package and the package
at the base ref with `griffe` (`an-py scripts/detect-breaking-changes.py:56-64@40155da`). It then walks the old
package's public members, those not starting with an underscore (`:13-20`), and reports every member that is no
longer present in the new package, printing its kind and dotted path (`:32-45`). Imports (aliases) are skipped at
the package root and inside `types/` (`:14-18`, `:33-36`), with a comment that they are part of the public API but
nothing prevents changing them. The script prints "Breaking changes detected!" and exits 1 when anything is
reported (`:68-76`).

It needs the base ref as an argument and fails with a message if it is missing (`:50-54`). It is the only detector
that sees a removed method whose tests were also removed; it was added in the Python commit that detects "breaking
changes when removing endpoints" (`e731375`, 2025-08-08, commit message; the Go changelog repeats the same message
for `f032e99`). The TypeScript and Go jobs have no equivalent. Whether the TypeScript and Go removal-detection
was ever done another way is UNCONFIRMED.

## 5. The public-API test layout per language

Each Anthropic SDK, and openai-python, keeps one generated test file per resource, opening with the generated-file
banner. A test calls each public method once with required parameters, once with all parameters, and, in Python and
TypeScript, through the raw-response and streaming-response variants. The tests run against a local mock of the
API spec on port 4010; setting `TEST_API_BASE_URL` points them elsewhere. The mock is the `scripts/mock` script,
which reads the spec URL from `.stats.yml` (`an-ts scripts/mock:7-12@4368602`). For breaking-change detection the
mock is not needed, because the tests are only compiled.

| Language | Where | Shape | Cite |
|---|---|---|---|
| TypeScript | `tests/api-resources/<resource>.test.ts`, nested to follow the resource tree (`beta/messages/batches.test.ts`) | Jest, one `describe('resource <name>')` per file; a test per method, plus an "all params" form that sets an invalid path on the request options to force an error | `an-ts tests/api-resources/models.test.ts:1-34@4368602` |
| Python | `tests/api_resources/test_<resource>.py`, with `__init__.py` files and subfolders for nested resources | pytest, one class per resource (`TestModels`), a loose and a strict client parametrisation, tests named `test_method_<m>`, `test_method_<m>_with_all_params`, `test_raw_response_<m>`, `test_streaming_response_<m>` | `an-py tests/api_resources/test_models.py:1-50@40155da` |
| Go | root package `anthropic_test`: `<resource>_test.go` beside the sources, 14 resource files plus the hand-written `messageutil_test.go` and `schemautil_test.go` | Go `testing`, `Test<Resource><Method>WithOptionalParams`, skipped when the mock is down | `an-go model_test.go:1-42@80df704` |

For openai-python the layout is the Python one (`oa-py tests/api_resources/test_models.py:1@5e36cd3`), with 83 test
files under `tests/api_resources/` at the pin and a root of hand-written tests beside it (for example
`tests/test_client.py`, `tests/test_module_client.py`).

**What the layout implies for stainlex.** The generated tests are the contract: the detector reuses them, so the
generator must emit one test per public method with the current signature, and must keep emitting the files the
script lists.

## 6. Second-tag pins with a real break

Each reference SDK has a second tag, pinned in `test/reference/<fixture>-<tag>/reference.json`. Each pin holds
`api.md`, `.stats.yml` where present, and `scripts/`, taken from the commit and hashed like the other fixtures
(`pnpm reference:fetch <fixture>`). The break between each second tag and the main pin is a removed method.

The anthropic SDKs stopped removing methods before the pinned releases: the method lists in `api.md` at the pinned
tags and at the tags just after them (Python v0.91.0 to v0.93.0, Go v1.32.0 to v1.34.0, TypeScript 0.86.0 to 0.88.0)
only gain methods. The second tags are therefore older, and the break is what a user upgrading across the
boundary would meet. The pairs below were found by comparing the `client.` method lines of `api.md` across tags
and then checked in the cached `api.md`.

| Fixture | Second tag and commit | Break against the main pin | Where in `api.md` |
|---|---|---|---|
| `anthropic-sdk-python-0.40.0` | `v0.40.0`, `e7c5fd1` (the next tag, `v0.41.0`, no longer has it) | The two methods `client.beta.prompt_caching.messages.create` and `...messages.stream` are gone from `v0.90.0` | `api.md:167-168` at `e7c5fd1` |
| `anthropic-sdk-typescript-0.32.1` | `sdk-v0.32.1`, `52bed05` (next tag `sdk-v0.33.0`) | `client.beta.promptCaching.messages.create` and `.stream` are gone from `sdk-v0.85.0` | `api.md:148-149` at `52bed05` |
| `anthropic-sdk-go-0.2.0-alpha.5` | `v0.2.0-alpha.5`, `eafcc8d` (next tag `v0.2.0-alpha.6`) | `client.Beta.PromptCaching.Messages.New` is gone from `v1.31.0` | `api.md:129-137` at `eafcc8d` |
| `openai-python-1.65.0` | `v1.65.0`, `939c861` (next tag `v1.66.0`) | The 20 methods of `client.beta.vector_stores` (create, retrieve, update, list, delete, and the file and file-batch methods) are gone from `v2.53.0` | `api.md:339-341` and on, at `939c861` |

The same prompt-caching removal appears in all three Anthropic SDKs because it is one spec change reaching
all three languages. In each case the method names are from the `api.md` method lines; whether the surviving API
offers a successor with the same behaviour (for example a non-beta `messages` method) was not examined, so
"renamed" versus "removed" is UNCONFIRMED. The openai fixture is in the same state: the vector-store methods exist
at `v2.53.0` under `client.vector_stores`, which was seen only as a count of `vector_stores` lines at `v2.20.0` (23), so
treat it as a probable move out of `beta`, not a verified rename.

The breaks lie before the detector existed (it first appears in mid-2025), so these tags do not show the
detector firing. They give the surface diff a known removed method for the M6 surface-diff tests, and no more.

## 7. UNCONFIRMED: no Stainless-origin evidence

Items that fail the provenance rule, with the reason. Task 545 writes stainlex's own shape for each and labels it
as stainlex's own.

| Item | Reason |
|---|---|
| `oa-py` workflow at `5e36cd3`: the merge-queue and manual triggers (`:7-20`), the `contents: read` permission (`:22-23`), the `BASE_SHA` environment variable and the three-way base expression (`:30-32`), the `Calculate fetch-depth` condition (`:34-39`), the missing-script guard (`:60`), full-SHA action pins (`:41,47,69,86,92`), Rye with cache (`:46-53`), `FETCH_DEPTH: 0` | Customer-owned. Added by human commits `875a5c2`, `24b7cd1`, `cbdc98b`, `58184ad` (2026-03 to 2026-08), none of them Stainless. |
| `oa-py` job `agents_sdk` (`:63-106`): checks out `openai/openai-agents-python`, links the local SDK into it and runs its `mypy` | Added by the human commit `74b1e6f` (2025-12-16). Not a Stainless job. |
| `oa-py scripts/detect-breaking-changes` at `5e36cd3` (24 lines) and `scripts/pyrightconfig.breaking-changes.json` (4 lines: extends `pyproject.toml`, sets `reportDeprecated` off) | Last changed by human commit `8be9907`; the pyright file exists only from that commit. The script now runs `./scripts/lint` with `PYRIGHT_PROJECT` set to that file (`:24`). |
| The checkout line of `an-ts`'s workflow, `@v6` | Arrived in the release squash `7b4849b`; the bot-authored origin `b181568` has `@v4`. |
| Whether Stainless generates the per-SDK test-path list in the script | Not observed (section 3). |
| Whether TypeScript and Go have any removed-symbol detector | Not found in the pinned trees. |
| That a successor exists for each removed method in section 6 | Not examined. |
| The effect of the `codeflow.detect_breaking_changes` config key on any of these files | No `stainless.yml` is public for these SDKs, and no observed file shows how the key switches this job on or off. |

**Stainless-origin shape of the openai-python job.** The bot commit `oa-py 72e0ad6` (2025-08-19, before the
Castiron switch) added the workflow, both scripts, and a `.stats.yml` change. At that commit the workflow is the
Anthropic Python workflow with Rye in place of `uv` (installed by script, version 0.44.0) and `checkout@v4`
(`oa-py .github/workflows/detect-breaking-changes.yml:1-42@72e0ad6`), and the bash script has no pyright
override (`oa-py scripts/detect-breaking-changes:1-24@72e0ad6`). That origin shape confirms the Python
two-detector design across two customers and is usable as evidence; the `v2.53.0` shape is not.

## 8. What this means for the stainlex job (input to task 545)

Observed and usable:

- one workflow file named `detect-breaking-changes.yml`, one job, triggered by a pull request into `main` or `next`;
- fetch depth of commit count plus one, and the pull request base SHA as the single baseline argument;
- the base commit's own copy of the script is used, so removing tests does not hide a break;
- the check restores the base's generated tests onto the current tree and type-checks them, never running them;
- Python adds a public-symbol diff, run before the test check.

Not observed, so stainlex's own choice and labelled so: the merge-queue and manual triggers, the permission block,
action pins by SHA, a diff of public symbols for TypeScript and Go, and a job that runs against downstream consumers.
