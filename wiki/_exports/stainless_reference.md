# Stainless — everything it provided

A complete, paraphrased reference of the Stainless SDK generator's features, captured 2026-10-28
after its hosted service began winding down. Every claim cites its source in the page it came from.

> **This file is generated. Do not edit it.**
> It is a concatenation of the canonical stainlex wiki pages, produced for sharing outside the
> wiki. Edit the source pages instead; this file is overwritten on every regeneration.
>
> Source pages listed under each heading. Generated from `stainlex/wiki/`.




---

# Reference

<!-- source: 03-stainless-reference/breaking-change-observed-v1.md -->

## Breaking-change detection workflows observed in public Stainless SDKs (v1)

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

### 1. Provenance of each file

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

### 2. The workflow, as the four SDKs have it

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

### 3. The check script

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

### 4. The Python symbol check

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

### 5. The public-API test layout per language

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

### 6. Second-tag pins with a real break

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

### 7. UNCONFIRMED: no Stainless-origin evidence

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

### 8. What this means for the stainlex job (input to task 545)

Observed and usable:

- one workflow file named `detect-breaking-changes.yml`, one job, triggered by a pull request into `main` or `next`;
- fetch depth of commit count plus one, and the pull request base SHA as the single baseline argument;
- the base commit's own copy of the script is used, so removing tests does not hide a break;
- the check restores the base's generated tests onto the current tree and type-checks them, never running them;
- Python adds a public-symbol diff, run before the test check.

Not observed, so stainlex's own choice and labelled so: the merge-queue and manual triggers, the permission block,
action pins by SHA, a diff of public symbols for TypeScript and Go, and a job that runs against downstream consumers.

<!-- source: 03-stainless-reference/config-reference-client-and-runtime.md -->

## Config reference — client, auth, pagination and streaming

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This sub-page of the [config reference](config-reference.md) covers:

- `environments`
- `security` and `security_schemes`
- `client_settings`
- `query_settings` and `multipart_settings`
- `pagination`
- `streaming`

What the generated SDKs do with these keys at runtime is described in [SDK runtime features](sdk-runtime-features.md).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [P] | https://www.stainless.com/docs/sdks/configure/pagination/ |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |

Rows are sourced from [R] unless a row says otherwise.

### `environments`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `environments.*` | URL string (may contain `{var}`) | yes [S] | first entry | Maps an environment name to its base URL. The first entry is the default. `{var}` placeholders are filled from client options that set `server_variable`. | [F10](../02-spec/f10-client-and-environments.md) |

### `security` and `security_schemes`

`security_schemes.*` follows the OpenAPI shapes: http bearer, basic or digest; apiKey; and oauth2.
`x-stainless-auth` is the only Stainless addition.

OAuth 2.0 was a paid feature [C]:
- the SDK runs the client-credentials flow itself;
- for the authorization-code flow it generates only Bearer auth.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `security[]` | map scheme → scopes[] | no | spec `security` | Alternative auth requirement sets. An empty `{}` entry means no auth is accepted. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.type` | `http`, `apiKey` or `oauth2` | yes | — | Scheme kind. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.description` | string | no | — | Description. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.scheme` | `bearer`, `basic` or `digest` | yes (http) | — | HTTP auth scheme. Digest is skipped on unsupported targets (`Security/DigestAuthNotSupported`). | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.bearerFormat` | string | no | — | Bearer format hint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.x-stainless-auth.scheme_keyword` | string | no | `Bearer` / `Basic` | Replaces the `Authorization` prefix, for example with `Token` [C]. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.x-stainless-auth.disable_base64` | boolean | no | — | Basic auth only: send the credentials without base64 encoding. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.in` | `header` or `query` | no | `header` [S] | Where an API key is sent. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.name` | string | yes (apiKey) | — | Header or query name for an API key. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows` | object | yes (oauth2) | — | OAuth flows: `implicit`, `password`, `clientCredentials`, `authorizationCode`. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.tokenUrl` | string | yes (except implicit) | — | Token endpoint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.authorizationUrl` | string | yes (implicit, authorizationCode) | — | Authorization endpoint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.refreshUrl` | string | no | — | Refresh endpoint. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes.*.flows.*.scopes` | map | yes | — | Available scopes. | [F11](../02-spec/f11-authentication.md) |

### `client_settings`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `client_settings.opts` | map name → ClientOpt | no | `{}` [S] | Extra client constructor arguments, such as API keys. In Go these are extra request options. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.default_client_name` | string | no | `organization.name` | Name of the generated client class. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.default_client_example_name` | string | no | `client` | Variable name used for the client in examples. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `client_settings.default_env_prefix` | string | no | `organization.name` | Prefix for generated environment variable names, such as `ACME_BASE_URL`. An explicit `read_env` value is not prefixed. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.idempotency.header` | string | yes, in this form | — | Header that carries the idempotency key. The key is a `stainless-retry-<uuid>` value on non-GET requests and stays the same across retries [C]. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.omit_stainless_headers` | boolean | no | — | Stops all `X-Stainless-*` headers from being sent. Added in the 2026-03-04 changelog. | [F18](../02-spec/f18-escape-hatches.md) |
| `client_settings.default_headers` | map | no | `{}` [S] | Headers sent on every request. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.default_timeout` | ms or ISO 8601 | no | `PT60S` [S] (60 s) | Default timeout for each request. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.default_retries.max_retries` | integer | yes, in this form | `2` [S] | Retries per request. `0` disables retries. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.default_retries.initial_delay_seconds` | number | yes, in this form | `0.5` [S] | Delay before the first retry. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.default_retries.max_delay_seconds` | number | yes, in this form | `8` [S] | Cap on the exponential backoff. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `client_settings.response_headers` | map string → string | no | — | No description in [R] or [S]. Purpose UNCONFIRMED. | [F18](../02-spec/f18-escape-hatches.md) |
| `client_settings.python.default_http_limits.max_connections` | integer | no | httpx default | Python connection-pool size. | [F22](../02-spec/f22-python.md) |
| `client_settings.python.default_http_limits.max_keepalive_connections` | integer | no | httpx default | Python keep-alive connection limit. | [F22](../02-spec/f22-python.md) |
| `client_settings.python.default_http_limits.keepalive_expiry` | number (s) | no | httpx default | Python idle keep-alive expiry. | [F22](../02-spec/f22-python.md) |

**Note, 2026-11-07 (M2a task 30), beside `client_settings.idempotency.header`.** The observed form of the key is
`stainless-node-retry-<uuid4>`, not the docs' `stainless-retry-<uuid>`: Anthropic's TypeScript SDK 0.85.0 writes
it ([SDK runtime features](sdk-runtime-features.md), evidence row 4), and the conformance scenario
`f12-acceptance-5` asserts `^stainless-node-retry-` against stainlex's TypeScript SDK. The row's text stays as
recorded.

#### Client option — `client_settings.opts.*`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `client_settings.opts.*.type` | `boolean`, `number`, `string` or `integer` | yes | — | Value type. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.description` | string | no | — | Docstring. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.example` | any | no | — | Value used in tests and snippets. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.default` | any | no | — | Value used when the caller gives none. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.nullable` | boolean | no | — | Whether the option may be omitted. [R] describes it as "whether required". | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.read_env` | string | no | — | Environment variable the option falls back to. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.auth.security_scheme` | string | yes, in this form | — | The security scheme this option supplies credentials for. | [F11](../02-spec/f11-authentication.md) |
| `client_settings.opts.*.auth.role` | `value`, `username`, `password`, `client_id` or `client_secret` | no | — | Which credential part the option supplies. | [F11](../02-spec/f11-authentication.md) |
| `client_settings.opts.*.server_variable` | string | no | — | Fills this `{var}` in environment URLs. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_in_header` | string | no | — | Sends the value in this header on every request. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_as_query_param` | string | no | — | Fills this query param. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_as_body_param` | string | no | — | Fills this body param. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.send_as_path_param` | string | no | — | Fills this path param. It must be supplied on the client or on the call. | [F10](../02-spec/f10-client-and-environments.md) |
| `client_settings.opts.*.required_in_tests` | boolean | no | — | Passes the option in the generated tests. | [F35](../02-spec/f35-tests-and-mock-server.md) |

### `query_settings` and `multipart_settings`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `query_settings.nested_format` | `brackets` or `dots` | no | `brackets` [S] | Nested objects render as `a[b]=c` or `a.b=c`. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `query_settings.array_format` | `comma`, `repeat`, `indices` or `brackets` | no | `comma` [S] | Array rendering in query strings. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `multipart_settings.array_format` | `comma`, `repeat`, `indices` or `brackets` | no | per language | Array rendering in multipart bodies. When unset, each language keeps its own default (see below). | [F19](../02-spec/f19-serialisation-and-presence.md) |

Per-language defaults for `multipart_settings.array_format` when it is unset:

- TypeScript and Python: `brackets`
- Ruby and PHP: `repeat`
- Go v1: dotted `indices`
- Java, Kotlin, C# and Go v2: inherit `query_settings.array_format`

### `pagination`

The value is a single scheme or an array of named schemes.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `pagination[].name` | string | yes (array form) | — | Scheme name, referenced by `paginated:`. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].description` | string | no | — | Docstring. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].type` | `cursor`, `cursor_id`, `cursor_url`, `offset`, `page_number` or `fake_page` | yes | — | Page type. `cursor_id` is the recommended choice [P]. `fake_page` is never described (UNCONFIRMED). | [F13](../02-spec/f13-pagination.md) |
| `pagination[].request` | map of schema fragments | yes | — | The request params involved, each optionally tagged with `x-stainless-pagination-property`. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].response` | map of schema fragments | yes | — | The response fields involved, tagged the same way. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].param_location` | `query` or `body` | no | `query` [S] | Where the page params are sent. | [F13](../02-spec/f13-pagination.md) |
| `pagination[].continue_on_empty_items` | boolean | no | — | Keeps fetching after an empty page, until no next page can be formed. | [F13](../02-spec/f13-pagination.md) |

Each field inside `request`/`response` can carry an `x-stainless-pagination-property` object with these fields:

- `purpose`
- `from_header`: read the value from this response header
- `is_top_level_array`: the response itself is the items array
- `required`

The purposes are:

| Page type | Purposes |
|---|---|
| any | `items`, `has_next_page`, `max_per_page` |
| offset | `offset_count_param`, `offset_total_count_field`, `offset_count_start_field` |
| cursor | `next_cursor_param`, `next_cursor_field`, `previous_cursor_param`, `previous_cursor_field` |
| cursor_id | `cursor_item_id`, `next_cursor_id_param`, `previous_cursor_id_param` |
| cursor_url | `cursor_url_field` |
| page_number | `page_number_param`, `current_page_number_field`, `total_page_count_field` |

### `streaming`

Handlers are tried in order and the first match wins. A `kind: fallthrough` handler belongs last [ST].

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `streaming.on_event[].kind` | `event`, `data` or `fallthrough` | no | inferred | What the handler matches: an SSE event type, a data prefix, or anything. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].handle` | `yield`, `done`, `error`, `break` or `continue` | yes | — | The action on a match. At least one handler must `yield`. `done` drains the rest of the stream and ignores it. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].event_type` | string, string[] or null | yes (event kind) | — | SSE event type(s) to match. `null` matches events with no `event:` line. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].data_starts_with` | string | yes (data kind) | — | Matches when the data starts with this text, for example `[DONE]`. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `streaming.on_event[].error_property` | string | no | — | A property whose presence marks the chunk as an error. | [F14](../02-spec/f14-streaming-and-websockets.md) |

### Research of 2026-11-02 (Task 25)

These findings come from the live config reference and the client page. They were retrieved 2026-11-02;
the raw notes are in [raw evidence 09](../99-method/raw/09-m1b-research.md).

- **Precedence.** The config's `security` overrides the spec's `security`, and `security_schemes`
  overrides the spec's `components.securitySchemes`. That includes `x-stainless-auth` on a scheme.
- **Several credentials.** When more than one credential is provided, each one is sent on every request,
  subject to per-endpoint security.
  - Edition `2026-01-30` makes per-endpoint security the default. The opt-out is
    `settings.per_endpoint_security: false`.
  - Anthropic's TypeScript client merges its auth headers in a fixed order: the API key, then the
    bearer token. The rule that fixes the order is UNCONFIRMED.
- **`apiKey` in the query.** `in: query` is a documented value. No TypeScript SDK using it was found,
  so its generated form is UNCONFIRMED.
- **Page classes.** A TypeScript page class is named for its scheme's `name` in PascalCase. Knock's
  `entries_cursor` scheme gives the class `EntriesCursor`. See
  [TypeScript output observed](typescript-output-observed.md).
- **`style` and `explode`.** No source mentions them. Query encoding is described only through
  `query_settings`. The bracket diagnostics key on a parameter name that ends in `[]`. Whether Stainless
  reads `style` or `explode` at all is UNCONFIRMED.
- **`settings.suggest_all_potential_models`** (also on [README, OpenAPI and settings](config-reference-readme-openapi-settings.md)). With this flag set, `Model/Recommended`
  is raised for any schema that qualifies as a model candidate. Without it, only schemas used more than once
  are proposed.
- **The default initialisms.** `custom_casings` starts from a default set of initialisms:
  - 3ds, ach, acl, ai, api, ats, cpu, crm, db, dns, e2e, eeoc;
  - gb, gpu, hd, hris, html, http, https, id, ip, iso, jsonl, kb;
  - kyb, kyc, lfs, mb, mp3, mp4, nft, saml, sdk, sku, sms, ss, ssh, sso, url.

  `pdf` is **not** in the set. An entry with `initialism: false` removes a word from it. A plain-string
  `custom_casings` value is not documented.

<!-- source: 03-stainless-reference/config-reference-readme-openapi-settings.md -->

## Config reference — `readme`, `settings` and `openapi`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page is a sub-page of the [config reference](config-reference.md)
and covers three sections of the config: README examples, SDK-wide settings, and OpenAPI transforms and code
samples.

**Sources.** All were retrieved on 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [RM] | https://www.stainless.com/docs/sdks/configure/readme/ |
| [T] | https://www.stainless.com/docs/openapi/transforms/reference/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |
| [E] | https://www.stainless.com/docs/reference/editions/ |

Rows cite [R] unless they say otherwise.

### `readme`

Example slots:

- `default`: every other slot inherits from it, and it must have a response body.
- `headline`: the first snippet a reader sees.
- `pagination`: required whenever pagination is configured [RM].

Every slot is a ReadmeExampleMethod with the keys `type: request`, `endpoint`, `params`, `response_property`
and `assign_to`.

Per-language overrides sit under `readme.example_requests.<language>`, where `<language>` is one of
`typescript`, `python`, `go`, `java`, `kotlin`, `ruby`, `php`, `csharp`, `terraform`, `cli` or `sql`. Each
override takes the same slots. Python also has an extra `raw_streaming_response` slot.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `readme.example_requests` | object | yes [S] | — | The README example requests. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.default` | ReadmeExampleMethod | yes | — | Base example that every other slot inherits. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.headline` | ReadmeExampleMethod | yes | — | The first and most important example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.errors` | ReadmeExampleMethod | no | `default` | Error-handling example. The request itself must be well formed. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.errors.example_properties` | map | no | — | Response properties shown in the error example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.retries` | ReadmeExampleMethod | no | `default` | Retries example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.nested_params` | ReadmeExampleMethod | no | `default` | Nested-object params example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.http_agent` | ReadmeExampleMethod | no | `default` | Custom HTTP agent example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.raw_response` | ReadmeExampleMethod | no | `default` | Raw-response example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.timeouts` | ReadmeExampleMethod | no | `default` | Timeouts example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.default_headers` | ReadmeExampleMethod | no | `default` | Default-headers example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.pagination` | ReadmeExampleMethod | if paginated | — | Pagination example. It must use a paginated method. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.streaming` | ReadmeExampleMethod | if streaming | — | Streaming example. It must use a streaming method. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.file_uploads` | ReadmeExampleMethod plus file keys | no | — | File-upload example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.file_uploads.file_param` | string | yes, in this form | — | The request parameter that holds the file. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.file_uploads.file_path` | string | no | `my/file.txt` [S] | Path of the file the example uploads. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.python.raw_streaming_response` | ReadmeExampleMethod | no | — | Python-only example of a raw streaming response. | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.python.raw_streaming_response.type` | `request` | yes | — | Example kind. UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.python.raw_streaming_response.endpoint` | `verb /path` | yes | — | Endpoint the example calls. UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.python.raw_streaming_response.params` | map | yes | — | Query, body and path parameters for the example. UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.python.raw_streaming_response.assign_to` | string | no | — | Name of the variable the result is assigned to. UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.python.raw_streaming_response.response_property` | string | no | — | Response property the example logs. UNCONFIRMED (shape inferred from the generic example, raw/01-config-schema.md:115; no capture shows these keys under the Python override). | [F22](../02-spec/f22-python.md) |
| `readme.example_requests.*.type` | `request` | yes | — | Example kind. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.endpoint` | `verb /path` | yes | — | Endpoint the example calls. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.params` | map | yes | — | Query, body and path parameters for the example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.response_property` | string | no | — | Response property the example logs. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_requests.*.assign_to` | string | no | — | Name of the variable the result is assigned to. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.object` | `{type: model, model, property}` | no | — | Model used to show how an object is built and read. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.nullable` | same | no | — | Model used to show a nullable field. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.enum` | `{type: model, model, option}` | no | — | Model and enum member used in the enum example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.union` | `{type: model, model, property}` | no | — | Model used in the union example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.intersection` | `{type: model, model, property}` | no | — | Model used in the intersection example. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.*.model` | dotted path | yes | — | Model to use, for example `cards.transactions.transaction`. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.*.property` | string | yes (object form) | — | Property to show. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.example_types.*.option` | string | yes (enum form) | — | Enum member to show. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `readme.include_stainless_attribution` | boolean | no | `true` [S] | Adds a "powered by Stainless" line. Stainless charged for setting this to `false`. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |

### `settings`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `settings.license` | `Apache-2.0`, `MIT` or `{name, contents, extension}` | no | `Apache-2.0` [S] | Licence for every SDK. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.license.name` | SPDX id | yes, in this form | — | Name of a custom licence. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.license.contents` | string | yes, in this form | — | Text of a custom licence. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.license.extension` | string | no | — | File extension of the generated LICENSE file. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.per_endpoint_security` | boolean | no | `true` from edition `2026-01-30` | Sends only the schemes that the operation's own `security` allows. | [F11](../02-spec/f11-authentication.md) |
| `settings.file_header` | string | no | — | Comment placed at the top of every generated file, before Stainless's own "generated" line. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings.mock_server` | `steady` | no | `steady` [S] | Mock server the generated tests run against. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `settings.disable_mock_tests` | boolean | no | mock tests off by default | `true` reports every generated test that calls the mock server as skipped. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `settings.disable_tests` | boolean | no | — | **Deprecated** [S]. Renamed to `disable_mock_tests`; found only in the schema. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `settings.unwrap_response_fields` | string[] | no | — | Response envelope fields, such as `data`, that are unwrapped automatically. | [F6](../02-spec/f06-resources-and-methods.md) |
| `settings.unwrap_multiproperty_response_fields` | boolean | no | — | Unwraps envelopes even when they have more than one property. | [F6](../02-spec/f06-resources-and-methods.md) |
| `settings.positional_params` | `false` only | no | — | `false` makes every parameter a named argument, SDK-wide. | [F6](../02-spec/f06-resources-and-methods.md) |
| `settings.require_websocket_dependencies` | boolean | no | — | Lists WebSocket dependencies as required rather than optional. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `settings.suggest_all_potential_models` | boolean | no | — | Raises `Model/Recommended` for every schema that could become a model, not only repeated ones. | [F7](../02-spec/f07-models-and-naming.md) |
| `settings.python.license_classifier` | string | no | — | Licence classifier written into the PyPI metadata. | [F22](../02-spec/f22-python.md) |
| `settings.normalizer` | `v1` | no | v2 from edition `2026-05-06` | Restores the V1 spec normaliser. Documented only in [E]; the exact type is UNCONFIRMED. | [F7](../02-spec/f07-models-and-naming.md) |

### `openapi`

The transform commands are `update`, `append`, `merge`, `remove`, `copy` and `move`. They run in order before
generation and fail loudly. Targets are JSONPath-Plus queries, and an array target can mix in
`{matches_schema, ignore}` entries that select every schema deep-equal to a template [T].

`openapi.transformations` is the old name. [R] treats it as interchangeable with `openapi.transforms`; [S]
marks it deprecated.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `openapi.transforms[].command` | command name | yes | — | Transform to apply. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].reason` | string | yes | — | Why the transform exists. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.target` | JSONPath, or array of JSONPaths and `matches_schema` entries | yes (update, append, merge, remove) | — | Nodes the transform acts on. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.target[].matches_schema` | JSONPath | yes, in this form | — | Template schema; every deep-equal schema is matched. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.target[].ignore` | path or path[] | no | — | Paths left out of the match, such as the template itself. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.value` | any | yes (update, append, merge) | — | Value to set, append or deep-merge. `append` fails if the property already exists. `update` fails if the path is missing. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.template` | boolean | no | — | `update` only: enables `{{value}}` substitution inside strings. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.keys` | string[] | no | whole node | `remove` only: keys to delete from the target. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.from` | JSONPath matching one node | yes (copy, move) | — | Source node. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transforms[].args.to` | JSONPath (copy also accepts an array) | yes (copy, move) | — | Destination. Its parent must exist. A move within the same parent is a rename. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.transformations` | as `transforms` | no | — | **Deprecated** alias of `openapi.transforms`. | [F5](../02-spec/f05-openapi-transforms.md) |
| `openapi.code_samples` | provider name or map of provider flags | no | — | Writes SDK snippets into the output spec [DI]. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.readme` | boolean | no | — | Writes `x-readme.samples-languages`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.x-codeSamples` | boolean | no | — | Writes `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.redocly` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.mintlify` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.bump.sh` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.gitbook` | boolean | no | — | Alias for `x-codeSamples`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_samples.stainless` | boolean | no | — | Writes `x-stainless-snippets`. | [F36](../02-spec/f36-code-samples.md) |
| `openapi.code_sample_languages` | map language → boolean | no | every configured target on; `curl` and `powershell` off | Languages included in the code samples. | [F36](../02-spec/f36-code-samples.md) |

<!-- source: 03-stainless-reference/config-reference-resources.md -->

## Config reference — resources, methods and models

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This sub-page of the [config reference](config-reference.md) covers
`resources.*`: resources, the four method variants and the two model variants.

**Sources**, all retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WH] | https://www.stainless.com/docs/sdks/configure/webhooks/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |

**Conventions**

- `resources.*` also covers the reserved resources `$client` (methods sit on the client) and `$shared` (models
  only; methods are not allowed).
- Sub-resources nest the same shape recursively under `resources.*.subresources.*`.
- Language lists for `skip` and `only` use these values: `node`, `typescript`, `python`, `go`, `java`,
  `kotlin`, `ruby`, `terraform`, `cli`, `php`, `csharp`, `sql`, `http`, `openapi`.
- Every row is backed by [R] unless it names another source.

### Resource — `resources.*`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.models` | map name → string or Model | no | — | Named types in this resource. The value is a schema ref or a Model object. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.methods` | map name → string or Method | no | — | Methods in this resource. The value is the shorthand `verb /path` or a Method object. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.subresources` | map name → Resource | no | — | Nested namespaces, giving calls like `client.cards.transactions.retrieve()`. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.description` | string | no | — | Docstring for the resource. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.custom` | boolean | no | — | `true` swaps the generated resource for hand-written code kept in the repo. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.standalone_api` | boolean | no | — | `true` drops the names of this resource and its parents from generated type names. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.use_namespace_in_type_names` | boolean | no | language default | Forces resource-name prefixes on params and unnamed response types (`true`) or drops ancestor prefixes (`false`). By default Go prefixes and TypeScript does not. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.deprecated` | string or map language → string | no | — | Deprecation message for the resource. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.document` | boolean | no | — | `false` suppresses code-snippet documentation for the resource. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `resources.*.default_request_options.headers` | map | no | — | Headers sent on every request in this resource. | [F10](../02-spec/f10-client-and-environments.md) |
| `resources.*.skip` | boolean or language[] | no | — | Skips generation for the resource, everywhere or per language. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.only` | language[] | no | — | Generates the resource only for these languages. If both `skip` and `only` are set, `skip` wins and `Unsupported/SkipAndOnly` is raised. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.mcp` | boolean or object | no | — | Whether MCP tools are generated for the resource. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.mcp.tags` | string[] | no | — | Tags end users can filter tools by. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.terraform` | boolean or object | no | — | Opts the resource into the Terraform provider and configures it. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.name` | string | no | — | Terraform resource name; it is prefixed with the organisation name. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.timeouts` | boolean or object | no | — | Adds a timeouts attribute to the resource. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.timeouts.name` | string | no | `timeouts` [S] | Name of the timeouts attribute. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.timeouts.default` | ms or ISO 8601 | no | — | Default timeout for the whole Terraform operation, not for each request. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.resource` | boolean | no | — | Whether to generate the Terraform resource. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source` | boolean or object | no | — | Whether to generate data sources, and how. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.filtering.find_one_by_property_name` | string | no | `find_one_by` [S] | Name of the filter attribute on singular data sources. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.response_items.collection_property_name` | string | no | `items` [S] | Name of the results attribute on list data sources. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.response_items.default_max_rows` | number | no | `1000` [S] | Default maximum number of rows fetched. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.data_source.response_items.max_rows_property_name` | string | no | `max_items` [S] | Name of the max-rows attribute. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.unsupported_delete_behavior` | `warning` or `no_warning` | no | — | What happens on delete when there is no delete endpoint: nothing either way, with or without a warning. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.skip_tests_reason` | string | no | — | Skips the provider tests and records the reason. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.terraform.version` | integer | no | — | Schema version used for state migrations. Resources only. | [F29](../02-spec/f29-terraform.md) |

### Method — `resources.*.methods.*` (shared by every variant)

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.type` | `http`, `webhook_unwrap`, `websocket` or `alias` | no | `http` [S] | Selects the method variant. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.skip` | boolean or language[] | no | — | Skips the method, everywhere or per language. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.only` | language[] | no | — | Generates the method only for these languages. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.deprecated` | string or map language → string | no | — | Deprecation message. In the map form, `default` covers languages not listed. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.document` | boolean | no | — | `false` suppresses snippet documentation. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |

### HTTP method (`type: http`)

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.endpoint` | `verb /path` | yes | — | The endpoint the method calls. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.paginated` | boolean or scheme name | no | inferred | Marks the method as paginated, optionally naming the scheme to match. Methods named `list_*` are matched automatically. | [F13](../02-spec/f13-pagination.md) |
| `resources.*.methods.*.unwrap_response` | string or `false` | no | — | Response property to return directly instead of the envelope. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.positional_params` | string[] | no | last path param | Params generated as positional arguments, in this order. All others become named. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.body_param_name` | string | no | — | Name of the argument holding the request body. Required when the body is not an object. | [F6](../02-spec/f06-resources-and-methods.md) |
| `resources.*.methods.*.skip_test_reason` | string or map language → string | no | — | Skips the generated test, everywhere or per language, with a reason. | [F35](../02-spec/f35-tests-and-mock-server.md) |
| `resources.*.methods.*.default_request_options.timeout` | ms, ISO 8601 or null | no | client default | Per-method timeout. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `resources.*.methods.*.default_request_options.max_retries` | number | no | client default | Per-method retry count. | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| `resources.*.methods.*.docs.response_property` | string or `false` | no | — | Response property referenced in snippets. `false` logs the whole response. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `resources.*.methods.*.streaming` | object | no | — | Makes the method an SSE or JSONL stream. Stainless sold SSE as a paid feature [ST]. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.type` | `sse` or `jsonl` | no | inferred, else `sse` | Streaming protocol. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.param_discriminator` | string or null | yes | — | Request param that switches streaming on. `null` means the endpoint always streams. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.params_type_name` | string | no | inferred | Base name for the `…NonStreaming` and `…Streaming` param types. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.method_name` | string or `{go, ruby}` | no | — | Name of the separate streaming method in languages that have one. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.stream_event_model` | `$resource.$model` | no | response schema | Model for each event. It must be defined in the same resource. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.synthesize_event_and_data_properties` | boolean | no | — | Exposes the whole SSE event (event and data) as the event model. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.streaming.skip` | language[] | no | — | Languages that get no streaming support for this method. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.terraform.method` | `create`, `read`, `list`, `upsert`, `update`, `delete` or `skip` | no | inferred | The CRUD role of the endpoint in the Terraform resource. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.id_path_param` | string | no | — | Path param that carries the resource ID. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.id_property` | string | no | — | Property, in the path, body or response, that holds the resource ID. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.update_behavior` | `put` or `json_merge_patch` | no | merge-patch for PATCH, put otherwise | How update bodies are encoded. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.terraform.default_timeout` | ms or ISO 8601 | no | — | Timeout for the whole operation. | [F29](../02-spec/f29-terraform.md) |
| `resources.*.methods.*.mcp` | boolean or object | no | — | Whether an MCP tool is generated for the endpoint. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.mcp.tags` | string[] | no | — | Filter tags. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.mcp.tool_name` | string | no | — | Overrides the tool name. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.mcp.description` | string | no | — | Overrides the tool description. | [F31](../02-spec/f31-mcp-server.md) |
| `resources.*.methods.*.cli.enabled` | boolean | no | `true` [S] | Whether the method becomes a CLI command. | [F30](../02-spec/f30-cli-target.md) |
| `resources.*.methods.*.cli.filter` | GJSON string | no | — | Default response filter. `--filter` overrides it. | [F30](../02-spec/f30-cli-target.md) |
| `resources.*.methods.*.cli.format` | `auto`, `explore`, `json`, `pretty`, `raw` or `yaml` | no | target default | Default output format. `--format` overrides it. | [F30](../02-spec/f30-cli-target.md) |

### Webhook unwrap method (`type: webhook_unwrap`)

Generates a method that parses a webhook payload into a typed union and can verify Standard Webhooks
HMAC-SHA256 signatures. The spec must have a top-level `webhooks` section. Stainless sold this as a paid
feature [WH].

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.event_types` | map event name → operation | no | all webhook operations | Event names mapped to operations in the spec's `webhooks` section. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.webhook_key_opt` | string, object or null | no | — | The client option that holds the signing key. `null` generates a method that does not verify. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.webhook_key_opt.name` | string | yes, in this form | — | Name of the client option. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.webhook_key_opt.encoding` | `base64` or `utf-8` | no | `base64` [S] | Encoding of the signing key. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.discriminator` | string or OpenAPI discriminator | no | — | Field that distinguishes payload types. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.description` | string | no | — | Docstring. Also used by the `websocket` variant. | [F17](../02-spec/f17-webhooks.md) |
| `resources.*.methods.*.summary` | string | no | — | Short summary. Also used by the `websocket` variant. | [F17](../02-spec/f17-webhooks.md) |

### WebSocket method (`type: websocket`)

Experimental, and supported only in TypeScript and Python [R]. Only one WebSocket method is allowed per
resource [WS].

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.path` | string | yes | — | The WebSocket path. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.client_event_schema_uri` | schema ref | yes | — | Union of events the client sends. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.server_event_schema_uri` | schema ref | yes | — | Union of events the server sends. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.query_params_schema_uri` | schema ref | no | — | Schema for the connection query params. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `resources.*.methods.*.event_name_separator` | string | no | — | Splits event names into nested Python helper methods. | [F14](../02-spec/f14-streaming-and-websockets.md) |

### Alias method (`type: alias`)

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.methods.*.to` | method name | yes | — | The HTTP method in the same resource that this alias points to. Used for renames and endpoint version migrations. | [F6](../02-spec/f06-resources-and-methods.md) |

### Model — `resources.*.models.*`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `resources.*.models.*.type` | `model` or `alias` | no | `model` [S] | Selects the model variant. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.openapi_uri` | ref, bare name, JMESPath or JSONPath-plus | yes | — | The schema this model names. Every reference to it shares one type. A query must match exactly one schema. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.deduplicate` | string[] | no | — | Schemas that are not refs but are equal or close enough, rendered as references to this model. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.force_generation` | boolean | no | — | Generates the model even if no endpoint uses it. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.force_params_generation` | boolean | no | — | Generates the param class even if no endpoint uses it. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.param_model` | `$resource.$model` | no | — | The param version of this response model, with conversion helpers between them. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.to` | `$resource.$model` | yes, alias form | — | Target of a model alias, which may be in another resource. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.deprecated` | string or map | no | — | Deprecation message. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.skip` | boolean or language[] | no | — | Skips the model. | [F7](../02-spec/f07-models-and-naming.md) |
| `resources.*.models.*.only` | language[] | no | — | Generates the model only for these languages. | [F7](../02-spec/f07-models-and-naming.md) |

### Notes

- **Models in the spec.** Models and methods can also be declared in the spec with `x-stainless-model` and
  `x-stainless-method`. Config wins when both are set. See [OpenAPI extensions](openapi-extensions.md).
- **Java and Kotlin.** Alias models are not supported (`Java/UnsupportedAliasModel`). See the
  [diagnostics catalogue](diagnostics-catalogue.md).
- **Unconfirmed keys.** A method-level `cli.error_format` is mentioned in the description of
  `targets.cli.default_error_format` but is not defined. It is UNCONFIRMED.

### Research of 2026-11-02 (Task 25)

These findings come from the live [R] and from public generated SDKs. They were retrieved 2026-11-02;
the raw notes are in [raw evidence 09](../99-method/raw/09-m1b-research.md), and the TypeScript shapes in
[TypeScript output observed](typescript-output-observed.md).

- **What makes a model, and the role of `deduplicate`.** Declaring a model covers only references that are
  referentially equal to its schema, which in practice means `$ref`s to it. An equal copy that is not a
  `$ref` becomes the model only when it is listed in `deduplicate`. Without a model, the extensions page
  says a schema is inlined wherever it is used.
- **`standalone_api` in TypeScript.**
  - Isaacus sets `standalone_api: true` on `classifications.universal`. Its TypeScript SDK still writes
    `UniversalCreateParams`: the resource's own name stays, and the ancestor is dropped, as TypeScript
    does by default.
  - [R]'s sentence says the flag drops every prefix. Its Go example seems to show the opposite (true
    gives `ExternalCustomerListParams`). This is not resolved.
  - **UNCONFIRMED:** any effect of the flag on TypeScript names.
- **`use_namespace_in_type_names`.** When the key is absent, TypeScript does not prefix ancestors' names.
  Go always does.
- **`openapi_uri` queries.** JMESPath and JSONPath-plus are both valid, and a query must match exactly
  one schema. How a JMESPath value is told apart from a JSONPath-plus value is UNCONFIRMED.
- **`force_params_generation` and `param_model`.** What these keys mean is confirmed. Their TypeScript
  output was not found in any public SDK, so it is UNCONFIRMED.
  - Paired `X` and `XParam` types are common in TypeScript SDKs, but the key that produces them is
    unknown.
- **Links to a model declared under a sub-resource.** The cited forms are `<resource>.<model>` and
  `$resource.$model`. Spelling a link to a sub-resource model as `<resource>.<subresource>.<model>`,
  in an alias's `to`, a `param_model` or an `x-stainless-model` path, is UNCONFIRMED (stainlex
  accepts it, M1b task 31).
- **`custom: true`.** The resource's generated code is replaced by hand-written code supplied through the
  `customer_code` key.
- **`skip` and `only`.** One rule is documented: when both are set, `skip` is respected, and
  `Unsupported/SkipAndOnly` [W] is raised. The diagnostic names no scope. Resources, methods and models
  describe `skip` and `only` with the same wording, and no source gives a different rule for any of them.
- **`paginated` and plain `list`.** The pagination guide names only the `list_` prefix as matched
  automatically. [R] says an omitted `paginated` is decided by matching the configured pages.
  - Real configs set `paginated: false` on methods named plain `list`, for example
    `lightsparkdev-grid-api` and `OneBusAway-sdk-config`. That is evidence that plain `list` is matched
    too.

<!-- source: 03-stainless-reference/config-reference-targets.md -->

## Config reference — `targets`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This sub-page of the [config reference](config-reference.md) lists every
`targets.<lang>` key. The language-specific behaviour behind them is on the [target pages](targets/index.md).

**Sources** (all retrieved 2026-10-28; archive copies are at `https://web.archive.org/web/2026*/<url>`):

| Key | Source |
|---|---|
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |

Every row comes from [R] unless it is marked [S].

### Keys shared by every target

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.*.edition` | `<lang>.YYYY-MM-DD` | no | the oldest edition for that target | The target edition. It is independent of the top-level edition. | [F3](../02-spec/f03-editions.md) |
| `targets.*.production_repo` | `org/repo[#branch]` or null | no (yes for terraform) | none (staging only) | The customer-owned repo to publish from, with an optional target branch. | [F37](../02-spec/f37-custom-code-preservation.md) |
| `targets.*.readme_title` | string | no | — | The README heading, in the form `<Title> API Library`. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `targets.*.screencast` | URL | no | — | A demo video for the README: .mp4, .webm or .mov, under 10 MB. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `targets.*.skip` | boolean | no | — | Turns off generation for this target. | [F20](../02-spec/f20-target-contract.md) |
| `targets.*.keep_files` | string[] | no | — | Repo paths that codegen must never delete. | [F37](../02-spec/f37-custom-code-preservation.md) |
| `targets.*.publish.github.release_assets` | (path or `{name, path}`)[] | yes, in this form | — | Extra files attached to each GitHub Release. | [F39](../02-spec/f39-publishing.md) |
| `targets.*.publish.github.release_assets[].name` | string | no | — | Display name for the asset. | [F39](../02-spec/f39-publishing.md) |
| `targets.*.publish.github.release_assets[].path` | string | yes | — | Path to the asset, relative to the repo root. | [F39](../02-spec/f39-publishing.md) |
| `targets.*.publish.release.branch` | string | no | `main` [S] | The branch release-please targets. | [F38](../02-spec/f38-versioning-and-release.md) |
| `targets.*.publish.release.prerelease` | boolean | no | `true` [S] | Whether GitHub Releases are marked as pre-releases. | [F38](../02-spec/f38-versioning-and-release.md) |

### TypeScript — `targets.typescript`

Editions: `typescript.2025-10-08` and `typescript.2025-10-10`. See [TypeScript](targets/typescript.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.typescript.package_name` | string | yes | — | Name of the npm package and the import. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.publish.npm` | boolean or object | yes | — | Publish to npm. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.npm.auth_method` | `access-token` or `oidc` | no | `access-token` [S] | How the npm publish authenticates. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.npm.release_environment` | string | no | — | GitHub environment for the publish workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr` | boolean or object | no | — | Publish to JSR. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr.package_name` | string | yes, in this form | — | The JSR package name. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr.use_access_token` | boolean | no | OIDC | Use an access token instead of OIDC. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.publish.jsr.release_environment` | string | no | — | GitHub environment for the publish workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.browser.state` | `allow`, `disallow` or `dangerous_allow` | no | `allow` [S] | Whether the SDK runs in browsers. `dangerous_allow` requires an explicit opt-in flag. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.browser.message` | string | no | — | The error thrown when the SDK is used in a browser that is not allowed. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.browser.headers` | map | no | — | Headers sent on requests made from browsers. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.node_migration.previous_version` | string | yes, in this form | — | Version string used in the node→typescript migration guide. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.node_migration.migrated_version` | string | yes, in this form | — | Target version string used in the migration guide. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.enable_treeshaking` | boolean | no | — | Lets users import a subset of resources, for smaller bundles. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.package_manager` | `pnpm` or `yarn` | no | `yarn` [S]; pnpm from `typescript.2025-10-10` | Package manager used to build the SDK. | [F21](../02-spec/f21-typescript.md) |
| `targets.typescript.options.mcp_server` | boolean or object | no | — | Generates an MCP server in `packages/mcp-server`. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.package_name` | string | no | `<typescript-package>-mcp` | Name of the MCP package. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.enable_code_tool` | boolean | no | `true` [S] | Code-execution tool: runs model-written TypeScript against the SDK in a sandbox. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.enable_docs_tool` | boolean | no | `true` [S] | SDK docs-search tool. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` | boolean | no | — | **Deprecated** [S]: the tool was removed. Present only in the schema. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.generate_cloudflare_worker` | boolean | no | — | Emits a Cloudflare Worker that serves as a remote MCP server with its own OAuth. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.instructions` | string | no | none | Instructions sent to the client when the server initialises. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.authorization_servers` | string[] | yes, in this form | — | OAuth authorisation servers advertised over Streamable HTTP. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.scopes_supported` | string[] | no | — | Scopes advertised. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.publish.docker` | false, image name, or object | no | — | Docker image publishing. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.docker.image_name` | string | yes, in this form | — | Image name, for example `myorg/my-api-mcp`. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.docker.registry` | string | no | `docker.io` [S] | Registry to push to. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.docker.release_environment` | string | no | — | GitHub environment for the Docker workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.typescript.options.mcp_server.publish.github.release_assets` | as shared key | no | — | Release assets for the MCP package. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.publish.release.branch` | string | no | `main` [S] | Release branch for the MCP package. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.publish.release.prerelease` | boolean | no | `true` [S] | Whether MCP releases are marked as pre-releases. | [F31](../02-spec/f31-mcp-server.md) |
| `targets.typescript.options.mcp_server.host.stainless` | boolean | yes, in this form | — | **Deprecated** [S]: published the server to Stainless hosting, which became a dashboard toggle. Present only in the schema. | [F31](../02-spec/f31-mcp-server.md) |

### Node (deprecated) — `targets.node`

`targets.node` is deprecated in favour of `typescript`. Its only edition is `node.2025-10-08`. It accepts the
TypeScript keys `package_name`, `publish.npm` (boolean only), `publish.jsr.*`, `options.mcp_server.*` and
`options.browser.*`, with the same meanings.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.node.package_name` | string | yes | — | Package name. | [F21](../02-spec/f21-typescript.md) |
| `targets.node.publish.npm` | boolean | yes | — | Publish to npm. | [F39](../02-spec/f39-publishing.md) |
| `targets.node.options.browser.state` | as TypeScript | no | — | Browser support. | [F21](../02-spec/f21-typescript.md) |
| `targets.node.options.mcp_server` | as TypeScript | no | — | MCP server. | [F31](../02-spec/f31-mcp-server.md) |

### Python — `targets.python`

Editions: `python.2025-10-08` and `python.2025-11-20`. See [Python](targets/python.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.python.package_name` | string | yes | — | Import name. | [F22](../02-spec/f22-python.md) |
| `targets.python.project_name` | string | no | `package_name` | The `pip install` distribution name. | [F22](../02-spec/f22-python.md) |
| `targets.python.publish.pypi` | boolean or object | yes | — | Publish to PyPI. | [F39](../02-spec/f39-publishing.md) |
| `targets.python.publish.pypi.auth_method` | `api-token` or `oidc` | no | `api-token` [S] | How the PyPI publish authenticates. | [F39](../02-spec/f39-publishing.md) |
| `targets.python.publish.pypi.release_environment` | string | no | — | GitHub environment for the publish workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.python.publish.pypi.package_name` | string | no | — | Deprecated in favour of `project_name` (`Python/PyPiPackageNameDeprecated`). | [F39](../02-spec/f39-publishing.md) |
| `targets.python.options.use_uv` | boolean | no | true from `python.2025-11-20` | Use uv rather than Rye. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.use_eager_iterables` | boolean | no | — | Generate an eager iterable type so that Pydantic validates items up front. Present only in the schema [S]. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.python_version_range` | string | no | `>= 3.9` [S] | Supported Python range. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.websockets_extra_name` | string | no | — | Rename the WebSocket extra. | [F22](../02-spec/f22-python.md) |
| `targets.python.options.standardwebhooks_extra_name` | string | no | — | Rename the Standard Webhooks extra. | [F22](../02-spec/f22-python.md) |

### Go — `targets.go`

Editions: `go.2025-10-08`, `go.2026-2-3`, `go.2026-03-10` and `go.2026-04-15`. The changes in the three newer
editions are UNCONFIRMED. See [Go](targets/go.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.go.package_name` | string | yes | — | Name of the root package. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.go_module_path_override` | string | no | `{host}/{repo}` | Overrides the module path. The major-version suffix is still appended. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.option_package_name` | string | no | `option` [S] | Name of the options package. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.client_name` | string | no | `Client` [S] | Name of the client struct; the constructor becomes `New<Name>`. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.go_language_version` | string | no | — | Go version used. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.code_style` | `v2`, `v2_migration`, `v1` or null | no | — | Undocumented; its meaning is UNCONFIRMED. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.enable_v2` | boolean (prose also mentions `migration`) | no | `false` | Turns on the V2 generator, which is not backward compatible with V1. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.union_property_getters` | boolean | no | `true` [S] | Getters for nested union properties. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.subtle_union_naming` | boolean | no | — | Drops the `-Union` suffix and the `Of-` prefix from union names. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.remove_params_suffix` | boolean | no | — | Drops the `-Param` suffix (V2 only). | [F23](../02-spec/f23-go.md) |
| `targets.go.options.path_param_encoding` | boolean | no | true | `false` stops path params being URI-encoded. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.escape_html_in_json` | boolean | no | true | Matches the stdlib behaviour of escaping HTML in JSON. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.nullable_map_items` | boolean | no | true from `go.2026-04-15` | Uses pointers for nullable items inside maps and arrays. | [F23](../02-spec/f23-go.md) |
| `targets.go.options.back_compat_options_field_name` | boolean | no | `true` [S] | `false` makes the `Options` field on client and service structs private. | [F23](../02-spec/f23-go.md) |

### Java and Kotlin — `targets.java`, `targets.kotlin`

Both targets accept the same keys, each with the edition `<lang>.2025-10-08`. See [Java](targets/java.md) and
[Kotlin](targets/kotlin.md).

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.java.reverse_domain` | string | yes | — | Base package, for example `com.example.api`. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.maven` | boolean or object | yes | — | Publish to Maven Central. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.group_id` | string | no | `reverse_domain` | Maven groupId. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.artifact_id` | string | no | `<org>-java` | Maven artifactId. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.sonatype_platform` | `portal` or `ossrh` | no | `ossrh` [S] | Sonatype flow to use. New accounts should use `portal`. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.maven.sonatype_host` | string | no | `s01.oss.sonatype.org` [S] | Sonatype host. | [F39](../02-spec/f39-publishing.md) |
| `targets.java.publish.docs` | boolean | no | `true` [S] | Ship HTML docs in the JAR. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.proguard` | boolean | no | `true` [S] | Ship ProGuard keep rules. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.graalvm_metadata` | boolean | no | — | Ship GraalVM reachability metadata. | [F24](../02-spec/f24-java.md) |
| `targets.java.publish.spring_boot_starter` | boolean | no | — | Publish a Spring Boot starter artifact. | [F24](../02-spec/f24-java.md) |
| `targets.java.options.gradle_properties.jvm_min_memory` | string | no | `2g` | Gradle JVM minimum heap. | [F24](../02-spec/f24-java.md) |
| `targets.java.options.gradle_properties.jvm_max_memory` | string | no | `8g` | Gradle JVM maximum heap. | [F24](../02-spec/f24-java.md) |
| `targets.kotlin.reverse_domain` | string | yes | — | As for Java. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.maven` | boolean or object | yes | — | As for Java, including `group_id`, `artifact_id`, `sonatype_platform` and `sonatype_host`. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.group_id` | string | no | `reverse_domain` | Maven groupId. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.artifact_id` | string | no | `<org>-java` per [R] (the Kotlin suffix is UNCONFIRMED) | Maven artifactId. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.sonatype_platform` | `portal` or `ossrh` | no | `ossrh` [S] | Sonatype flow to use. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.maven.sonatype_host` | string | no | `s01.oss.sonatype.org` [S] | Sonatype host. | [F39](../02-spec/f39-publishing.md) |
| `targets.kotlin.publish.docs` | boolean | no | `true` [S] | Ship HTML docs. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.proguard` | boolean | no | `true` [S] | Ship ProGuard rules. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.graalvm_metadata` | boolean | no | — | Ship GraalVM metadata. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.publish.spring_boot_starter` | boolean | no | — | Publish a Spring Boot starter. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.options.gradle_properties.jvm_min_memory` | string | no | `2g` | Gradle JVM minimum heap. | [F25](../02-spec/f25-kotlin.md) |
| `targets.kotlin.options.gradle_properties.jvm_max_memory` | string | no | `8g` | Gradle JVM maximum heap. | [F25](../02-spec/f25-kotlin.md) |

### Ruby, PHP and C#

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.ruby.gem_name` | string | yes | — | Gem name. | [F26](../02-spec/f26-ruby.md) |
| `targets.ruby.package_name` | string or null | no | PascalCase of `gem_name` | Name of the root module. | [F26](../02-spec/f26-ruby.md) |
| `targets.ruby.publish.rubygems` | boolean | yes | — | Publish to RubyGems. | [F39](../02-spec/f39-publishing.md) |
| `targets.ruby.options.client_name` | string | no | `Client` [S] | Name of the client class. | [F26](../02-spec/f26-ruby.md) |
| `targets.php.package_name` | string | yes | — | Root namespace inside the library, for example `Acme\Client`. | [F27](../02-spec/f27-php.md) |
| `targets.php.composer_package_name` | `vendor/name` | no | placeholder [S] | Composer and Packagist name. | [F27](../02-spec/f27-php.md) |
| `targets.php.composer_repository_url` | URL | no | — | Repository URL used by Composer and Packagist. Present only in the schema [S]. | [F27](../02-spec/f27-php.md) |
| `targets.php.publish.packagist` | boolean | yes, in this form | — | Publish to Packagist. Requires a public repo. | [F39](../02-spec/f39-publishing.md) |
| `targets.php.options` | empty object | no | — | No options defined. | [F27](../02-spec/f27-php.md) |
| `targets.csharp.package_name` | string | yes | — | Root namespace and package. | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.publish.nuget` | boolean | yes | — | Publish to NuGet. | [F39](../02-spec/f39-publishing.md) |
| `targets.csharp.strong_name.originator_key` | base64 .snk | yes, in this form | — | Assembly originator key used for strong naming. | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.strong_name.public_key` | string | yes, in this form | — | Matching public key. | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.options.language_version` | `10` or `12` | no | `12` [S] | C# language version (not the .NET version). | [F28](../02-spec/f28-csharp.md) |
| `targets.csharp.options.dotnetStandardTests` | boolean | no | `true` [S] | Also run the tests on .NET 4.6.2, to check .NET Standard 2.0 compatibility. | [F28](../02-spec/f28-csharp.md) |

### Terraform, CLI, OpenAPI and SQL

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `targets.terraform.provider_name` | string | yes | — | Provider name that users import. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.publish.hashicorp_registry` | boolean | yes | — | Release to the Terraform Registry. The repo must be named `terraform-provider-<name>`. | [F39](../02-spec/f39-publishing.md) |
| `targets.terraform.options.go_module_path_override` | string | no | — | Module path override. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.go_sdk_package` | string | no | — | Go SDK package to depend on. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.go_sdk_version` | string | no | — | Go SDK version to depend on. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.go_language_version` | string | no | — | Go version. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.infer_all_services` | boolean | no | true for new projects | Infer every possible resource and data source. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.generate_docs` | boolean | no | `true` [S] | Generate tfplugindocs documentation. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.timeouts` | boolean or `{name, default}` | no | name `timeouts` [S] | Timeouts attribute on every resource. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.timeouts.name` | string | no | `timeouts` [S] | Attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.timeouts.default` | ms or ISO 8601 | no | — | Default operation timeout. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.filtering.find_one_by_property_name` | string | no | `find_one_by` [S] | Filter attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.response_items.collection_property_name` | string | no | `items` [S] | List attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.response_items.default_max_rows` | number | no | `1000` [S] | Default maximum rows. | [F29](../02-spec/f29-terraform.md) |
| `targets.terraform.options.data_source.response_items.max_rows_property_name` | string | no | `max_items` [S] | Max-rows attribute name. | [F29](../02-spec/f29-terraform.md) |
| `targets.cli.binary_name` | string | no | repository name | Name of the binary. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.default_format` | `auto`, `explore`, `json`, `jsonl`, `pretty`, `raw` or `yaml` | no | — | Default output format. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.default_json_get_format` | same set | no | — | Default format for GET endpoints that return JSON. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.default_error_format` | same set | no | — | Default format for error output. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_module_path_override` | string | no | — | Module path override. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_sdk_package` | string | no | — | Go SDK package to wrap. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_sdk_version` | string | no | — | Go SDK version to wrap. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.options.go_language_version` | string | no | — | Go version. | [F30](../02-spec/f30-cli-target.md) |
| `targets.cli.publish.release_environment` | string | no | `codeflow.release_environment` | GitHub environment for the GoReleaser workflow. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.macos` | boolean or `{}` | no | — | macOS signing and notarisation. Exact semantics UNCONFIRMED. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.homebrew.tap_repo` | `org/homebrew-x` | yes, in this form | — | Homebrew tap repository. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.homebrew.homepage` | URL | no | — | Formula homepage. | [F39](../02-spec/f39-publishing.md) |
| `targets.cli.publish.homebrew.description` | string | no | — | Formula description. | [F39](../02-spec/f39-publishing.md) |
| `targets.openapi.options.files.*.with` | (`code-samples` or `transforms`)[] | yes, in this form | — | Output spec files and what each one contains. | [F32](../02-spec/f32-openapi-target.md) |
| `targets.sql.extension_name` | string | yes | — | PostgreSQL extension name. | [F33](../02-spec/f33-sql-target.md) |
| `targets.sql.publish.pgxn` | boolean | yes | — | Publish to PGXN. | [F39](../02-spec/f39-publishing.md) |
| `targets.sql.options` | empty object | no | — | No options defined. | [F33](../02-spec/f33-sql-target.md) |

**Open items (UNCONFIRMED):**

- The Go docs page shows a `targets.go.module_path` key that [R] and [S] do not define.
- The Terraform docs example uses `package_name` under the target.
- `typescript` `package_manager: npm` appears in a docs comment, but the enum allows only pnpm and yarn.
- The MCP-only blocks `code_exec_permissions` and `oauth_authorization_flow` appear on the MCP docs pages but
  are absent from [R] and [S]. See [MCP](targets/mcp.md).

<!-- source: 03-stainless-reference/config-reference.md -->

## Config reference — every `stainless.yml` key

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page and its four sub-pages list every key Stainless documented, at
every nesting level. For each key they give the type, the default, what it does, and the stainlex feature
that owns it.

**Sources** (all retrieved 2026-10-28; archive copies are at `https://web.archive.org/web/2026*/<url>`):

| Key | Source |
|---|---|
| [R] | Config reference, https://www.stainless.com/docs/reference/config/ |
| [S] | The machine JSON schema, recovered from the Wayback capture https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (captured 2026-05-17). The live `https://app.stainless.com/config.schema.json` still returns HTTP 522. |
| [E] | Editions, https://www.stainless.com/docs/reference/editions/ |
| [G] | Configure guide, https://www.stainless.com/docs/sdks/configure/ |

Research notes: [raw 07](../99-method/raw/07-reference-research.md) and [raw 01](../99-method/raw/01-config-schema.md).

---

### How to read these tables

- **Path notation.**
  - `*` stands for a map key you choose (a resource name, an option name).
  - `[]` stands for an array element.
  - `targets.*.` marks a key that every target accepts.
  - The type and meaning of each method-variant key are on [config-reference-resources](config-reference-resources.md).
- **Req.** "yes" means the schema [S] lists the key as required inside its parent.
- **Default.** Values come from the schema [S] or the reference prose [R]. "—" means none was documented.
- **Owner.** The [stainlex feature](../02-spec/index.md) responsible for honouring the key. Under
  [P1](../01-principles/principles.md), a key that stainlex does not honour yet raises a diagnostic. It is
  never dropped silently.
- **Unconfirmed defaults are labelled UNCONFIRMED.** Every row is backed by [R] unless it names another source.

### Sub-pages

| Page | Covers |
|---|---|
| [Resources, methods and models](config-reference-resources.md) | `resources.*` and every method variant (`http`, `webhook_unwrap`, `websocket`, `alias`) and model variant |
| [Client, auth, pagination and streaming](config-reference-client-and-runtime.md) | `environments`, `security`, `security_schemes`, `client_settings`, `query_settings`, `multipart_settings`, `pagination`, `streaming` |
| [Targets](config-reference-targets.md) | Every `targets.<lang>` key, including the MCP server options |
| [Readme, settings and OpenAPI](config-reference-readme-openapi-settings.md) | `readme`, `settings`, `openapi` (transforms and code samples) |

---

### Top-level keys

The schema [S] requires four top-level keys: `organization`, `environments`, `resources` and `readme`. The
reference [R] marks only `organization` as non-optional, but its own example always includes the other
three.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `edition` | date string | no | oldest (`2025-10-08`) | The top-level edition: an opt-in to breaking changes in config interpretation. Accepted values are `2025-10-08`, `2025-10-10`, `2026-01-30`, `2026-02-23` and `2026-05-06`. The last appears in [S] and [E] but not in the enum in [R]. It does not cascade to targets. See [editions](editions.md). | [F3](../02-spec/f03-editions.md) |
| `prefer_title_over_refnames` | boolean | no | true from edition `2026-02-23` | A top-level opt-out. Set it to `false` to name union variants by schema-ref name rather than `title`. Documented only in [E]; it is absent from [R] and [S]. | [F7](../02-spec/f07-models-and-naming.md) |
| `organization` | object | yes | — | Organisation metadata rendered into the README and SECURITY.md. | [F2](../02-spec/f02-config-file.md) |
| `targets` | map of target → object | no | `{}` [S] | The outputs to generate and how to publish them. See [targets](config-reference-targets.md). | [F20](../02-spec/f20-target-contract.md) |
| `environments` | map name → URL | yes [S] | — | Named base URLs; the first is the default. | [F10](../02-spec/f10-client-and-environments.md) |
| `resources` | map name → Resource | yes [S] | — | The SDK structure. `$shared` holds models only and `$client` holds methods placed on the client. | [F6](../02-spec/f06-resources-and-methods.md) |
| `readme` | object | yes [S] | — | The README example snippets. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `settings` | object | no | `{}` [S] | SDK-wide generation settings. | [F2](../02-spec/f02-config-file.md) |
| `query_settings` | object | no | `{}` [S] | How nested objects and arrays are serialised in the query string. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `multipart_settings` | object | no | `{}` [S] | How arrays are serialised in multipart bodies. | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `security` | array of `{scheme: [scopes]}` | no | the spec's top-level `security` | Overrides the security requirements in the OpenAPI spec. An empty object means auth is optional. | [F11](../02-spec/f11-authentication.md) |
| `security_schemes` | map | no | `components.securitySchemes` | Overrides the scheme definitions in the spec. | [F11](../02-spec/f11-authentication.md) |
| `client_settings` | object | no | `{}` [S] | Client constructor options, headers, retries, timeouts and idempotency. | [F10](../02-spec/f10-client-and-environments.md) |
| `pagination` | scheme or array of schemes | no | — | Named page schemes. | [F13](../02-spec/f13-pagination.md) |
| `unspecified_endpoints` | string[] | no | — | Endpoints, written `verb /path`, that are deliberately left out of every SDK. | [F6](../02-spec/f06-resources-and-methods.md) |
| `codeflow` | object | no | — | Release automation in GitHub. | [F38](../02-spec/f38-versioning-and-release.md) |
| `custom_casings` | map | no | `{}` [S] | Per-term casing and initialism overrides. | [F7](../02-spec/f07-models-and-naming.md) |
| `openapi` | object | no | — | Spec transforms and code-sample output. | [F5](../02-spec/f05-openapi-transforms.md) |
| `streaming` | object | no | — | Global SSE event handlers. | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `constants` | object | no | — | Constants exported from the root package. Python and TypeScript only. | [F7](../02-spec/f07-models-and-naming.md) |
| `diagnostics` | object | no | — | Suppression of individual diagnostics. | [F4](../02-spec/f04-diagnostics.md) |

The reference [R] opens its example file with a `# yaml-language-server: $schema=…config.schema.json` comment.
Stainlex reads that comment as an editor hint only.

### `organization`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `organization.name` | string | yes | — | The lowercase organisation name. The client name defaults to it; use `custom_casings` to change its capitalisation. | [F10](../02-spec/f10-client-and-environments.md) |
| `organization.docs` | string | no | — | Link to the API documentation, shown in the README. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.contact` | string | no | — | Support email, shown in the README. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.security_contact` | string | no | `contact` | Email for reporting vulnerabilities, written into SECURITY.md. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.security_policy_url` | string | no | — | Link to the security policy, written into SECURITY.md. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.security_policy_terms` | string | no | — | Extra policy terms, written as their own section of SECURITY.md. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `organization.github_org` | string | no | `stainless-sdks` [S] | The GitHub organisation the production SDKs live in. | [F37](../02-spec/f37-custom-code-preservation.md) |
| `organization.upload_spec` | boolean | no | `true` [S] | Publishes the input spec with the SDK so that CI can run mock-server tests. Turning it off also stops tests running automatically in CI. | [F35](../02-spec/f35-tests-and-mock-server.md) |

### `codeflow`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `codeflow.release_environment` | string | no | — | The GitHub environment the release workflow runs in. | [F39](../02-spec/f39-publishing.md) |
| `codeflow.publish_packages` | boolean | no | `true` [S] | Whether the GitHub automation includes publishing to registries. | [F39](../02-spec/f39-publishing.md) |
| `codeflow.reviewers` | string[] | no | — | Default reviewers assigned to the release PR. | [F38](../02-spec/f38-versioning-and-release.md) |
| `codeflow.code_owners` | map glob → owners[] | no | — | The CODEOWNERS file content written into each SDK repo. An Enterprise feature at Stainless. | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |
| `codeflow.detect_breaking_changes` | boolean | no | — | Compiles the previous release's public-API tests against the new SDK and reports failures as likely breaking changes. An Enterprise feature at Stainless. | [F41](../02-spec/f41-breaking-change-detection.md) |

### `custom_casings`

Each entry is keyed by a term (`custom_casings.<term>`) and takes one of three shapes:

- an initialism config;
- a casing config;
- a `{singular, plural}` pair of casing configs, for terms whose pluralisation needs customising.

There are 39 built-in initialisms [R]: 3ds, ach, acl, ai, api, ats, cpu, crm, db, dns, e2e, eeoc, gb, gpu,
hd, hris, html, http, https, id, ip, iso, jsonl, kb, kyb, kyc, lfs, mb, mp3, mp4, nft, saml, sdk, sku, sms,
ss, ssh, sso and url.

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `custom_casings.*.initialism` | boolean | yes, in this form | — | `true` treats the term as an abbreviation such as API or CPU. `false` removes a built-in initialism. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.snake` | string | yes, in this form | — | How the term renders in snake_case. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.pascal` | string | yes, in this form | — | How the term renders in PascalCase. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.capital` | string | yes, in this form | — | How the term renders as spaced Capital Words. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.camel` | string | yes, in this form | — | How the term renders in camelCase. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.singular` | casing config | yes, in this form | — | Casings for the singular form. | [F7](../02-spec/f07-models-and-naming.md) |
| `custom_casings.*.plural` | casing config | yes, in this form | — | Casings for the plural form. | [F7](../02-spec/f07-models-and-naming.md) |

### `constants`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `constants.package` | map name → value | yes | — | Values exported from the SDK's root package. Python and TypeScript only. | [F7](../02-spec/f07-models-and-naming.md) |

### `diagnostics`

| Key | Type | Req | Default | Meaning | Owner |
|---|---|---|---|---|---|
| `diagnostics.ignored` | map code → `true` or entry[] | yes | — | Suppresses a diagnostic code, such as `Model/NotFound`, everywhere (`true`) or only at listed places. Codes are listed in the [diagnostics catalogue](diagnostics-catalogue.md). | [F4](../02-spec/f04-diagnostics.md) |
| `diagnostics.ignored.*[].location` | string | yes, in this form | — | Suppresses the code only at this spec or config location. | [F4](../02-spec/f04-diagnostics.md) |
| `diagnostics.ignored.*[].target` | language | yes, in this form | — | Suppresses the code only for this target. | [F4](../02-spec/f04-diagnostics.md) |
| `diagnostics.ignored.*[].reason` | string | yes | — | Why the code is suppressed. A list entry may also be a plain string [R]. | [F4](../02-spec/f04-diagnostics.md) |

---

### Discrepancies and open items

- **Schema versus reference.**
  - [S] has five keys that [R] omits:
    - `targets.python.options.use_eager_iterables`
    - `targets.php.composer_repository_url`
    - `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` (deprecated)
    - `targets.typescript.options.mcp_server.host.stainless` (deprecated)
    - `settings.disable_tests` (deprecated)
  - Each is listed on the relevant sub-page.
  - [S] also flags `openapi.transformations` as deprecated in favour of `openapi.transforms`.
- **Edition-only keys.** `settings.normalizer` and `prefer_title_over_refnames` are documented only in [E].
  The exact type of `settings.normalizer` (the value `v1` is shown) is UNCONFIRMED.
- **Named in prose but never defined.** These names appear in prose or diagnostic text but are not defined as
  keys, so they are not listed as keys here:
  - `no_params_suffix`
  - `run_check_in_path`
  - method `cli.error_format`
  - `streaming.param_type_name`
  - `targets.go.module_path`
  - the MCP docs blocks `code_exec_permissions` and `oauth_authorization_flow`

  They are UNCONFIRMED. See [raw 07](../99-method/raw/07-reference-research.md).
- **Doc slip.** The editions page example writes `settings.client_opts`. It means `client_settings.opts`.

<!-- source: 03-stainless-reference/diagnostics-catalogue.md -->

## Diagnostics catalogue

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page catalogues every diagnostic code Stainless documented, explains
the severity scale, and describes how codes are suppressed. Stainlex keeps these codes verbatim so that
existing `diagnostics.ignored` entries keep working ([F4](../02-spec/f04-diagnostics.md),
[P6](../01-principles/principles.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [Q] | https://www.stainless.com/docs/quickstart-studio/ |
| [PUB] | https://www.stainless.com/docs/sdks/publish/ |
| [A] | https://github.com/stainless-api/upload-openapi-spec-action |

The meanings below are paraphrased. Messages in [D] carry `{placeholders}` such as the endpoint or schema
path, and most entries also suggest a fix.

### Severities

| Severity | Mark | Meaning [D] | Release guidance [D][PUB] |
|---|---|---|---|
| **Fatal** | F | Generation cannot run at all | — |
| **Error** | E | Undesired or unexpected behaviour, such as code that will not compile or a request that cannot be made [Q] | Fix before a 0.0.1 release; stay alpha or beta while any remain |
| **Warning** | W | Potentially undesired behaviour that harms the user experience without breaking the rest of the SDK | Fix before 1.0.0; stay on 0.0.x while any remain |
| **Note** | N | A possible improvement or misconfiguration | Investigate before 1.0.0; stay on 0.x.y while any are unacknowledged |

The generator always tries to produce output, even when diagnostics are present [Q].

### Suppression and failure thresholds

- **Suppressing in config.** `diagnostics.ignored` maps a code to `true` (suppress everywhere) or to a list of
  `{location, reason}`, `{target, reason}` or plain-string entries [R]. See the [config reference](config-reference.md).
- **Suppressing from editors.** The Studio and the language server offer an "ignore" quick action
  ([platform workflow](platform-workflow.md)).
- **Failing CI.** The GitHub Action's `fail_on` input sets the lowest severity that fails a CI build: `never`,
  `note`, `warning`, `error` or `fatal`. The default is `error` [A].
- **Unknown editions.** An unknown edition raises `Config/UnknownEdition`.

### Counts

[D] documents **218 codes** in **38 sections**: 7 Fatal, 70 Error, 79 Warning and 62 Note.

**Correction to [raw 03](../99-method/raw/03-platform-and-workflow.md):** the Misc section's codes have no
`Misc/` prefix. Only `FormatterCommandError` exists; `Misc/FormatterCommandError` does not.

### Owning feature by category

| Category prefix | Stainlex owner |
|---|---|
| `API`, Misc command errors | [F40](../02-spec/f40-preview-builds-and-ci.md), [F35](../02-spec/f35-tests-and-mock-server.md) |
| `Config`, `Transform` | [F2](../02-spec/f02-config-file.md), [F3](../02-spec/f03-editions.md), [F5](../02-spec/f05-openapi-transforms.md) |
| `Endpoint`, `Method`, `Resource`, `Response` | [F6](../02-spec/f06-resources-and-methods.md) |
| `Model`, `Name`, `Schema` | [F7](../02-spec/f07-models-and-naming.md) |
| `OAS`, `Operation`, `Path`, `Parameter`, `Reference` | [F1](../02-spec/f01-openapi-ingestion.md), [F19](../02-spec/f19-serialisation-and-presence.md) |
| `ClientOpt`, `Environment` | [F10](../02-spec/f10-client-and-environments.md) |
| `Security` | [F11](../02-spec/f11-authentication.md) |
| `Pagination` | [F13](../02-spec/f13-pagination.md) |
| `Streaming`, `WebSocket` | [F14](../02-spec/f14-streaming-and-websockets.md) |
| `Webhook` | [F17](../02-spec/f17-webhooks.md) |
| `Unsupported` | [F20](../02-spec/f20-target-contract.md) |
| `TypeScript`, `Python`, `Go`, `Java`, `Ruby`, `Php`, `CSharp` | F21–F28, for example [F21](../02-spec/f21-typescript.md) |
| `Terraform`, `CLI`, `MCP`, `Sql` | [F29](../02-spec/f29-terraform.md), [F30](../02-spec/f30-cli-target.md), [F31](../02-spec/f31-mcp-server.md), [F33](../02-spec/f33-sql-target.md) |
| `Readme`, `ReadmeExample` | [F34](../02-spec/f34-readme-and-repo-scaffolding.md) |

### Every documented code

| Code | Sev | Meaning (paraphrased) |
|---|---|---|
| `API/AppNotAuthorized` | E | The Stainless GitHub App lacks authorisation; it must be re-authorised. |
| `CLI/UnsupportedMethodType` | W | A method that is not HTTP is left out of the CLI. |
| `CLI/UnsupportedCookie` | W | A method with cookie params is left out of the CLI. |
| `CLI/UnsupportedContentType` | W | A method whose content type the CLI cannot send is left out. |
| `CSharp/CollapsedUnionHasRedundantModel` | N | A union reduces to its enum variant and both are models; only the enum model is used. |
| `CSharp/SchemaUnionDiscriminatorMissing` | N | A union with several object variants has no discriminator. |
| `ClientOpt/UnnecessarilyRequired` | W | A security client option is marked required when it need not be. |
| `ClientOpt/NotFound` | W | An unknown client option is referenced and ignored. |
| `Config/OpenAPIReferenceInvalid` | E | A config value points at an invalid spec location. |
| `Config/UnknownEdition` | E | The edition value is not one of the known editions. |
| `Config/Deprecated` | N | A config key has been renamed; the old name will be rejected in future. |
| `Endpoint/NotHttp` | E | A configured endpoint string is not a valid `verb /path`; it is skipped. |
| `Endpoint/NotFound` | E | A configured endpoint does not exist in the spec; it is skipped. |
| `Endpoint/NotSpecified` | E | The endpoint is listed in `unspecified_endpoints`, so no code is generated. Same message as `IsIgnored`. |
| `Endpoint/BothSpecifiedAndUnspecified` | E | The endpoint is both ignored and configured; it is still generated. |
| `Endpoint/NotConfigured` | N | A spec endpoint is missing from the config and is skipped. |
| `Endpoint/IsIgnored` | N | The endpoint is deliberately ignored through `unspecified_endpoints`. |
| `Environment/InvalidURL` | E | An environment URL template cannot be parsed. |
| `Environment/ProtocolRelativeURL` | N | An environment URL has no scheme (`//host`). |
| `Go/DuplicateVariantNameForUnion` | E | Two union variants map to the same Go name. |
| `Go/SnippetNotValid` | E | A Go example snippet is invalid. |
| `Go/AddedParamsSuffix` | W | A model's param type gained a `Param` suffix in Go; `x-stainless-go-rename-response-model` may be needed. |
| `Go/SchemaVariantRequiresDiscriminator` | W | A union variant lacks the discriminator property. |
| `Go/SchemaVariantTypeNotSupported` | W | Go does not yet support this variant type. |
| `Go/MultipleFormatsInUnion` | N | Union variants use different string formats. |
| `Go/DuplicateVariantDeserializationConditions` | N | Two variants deserialise under the same condition, so one can never be chosen. |
| `Go/SchemaUnionDiscriminatorMissing` | N | An object union has no discriminator. |
| `Go/NameNotAllowed` | N | A name is not allowed in Go; the reason is given. |
| `Java/UnsupportedAliasModel` | E | Alias models are not supported for Java or Kotlin and must be removed. |
| `Java/NameIsReserved` | W | A schema name clashes with a reserved name and is renamed. |
| `Java/NestedAndParentClassNamesConflict` | W | A nested class has the same name as a parent class and is renamed. |
| `Java/NameNotAllowed` | N | A name is not allowed in Java. |
| `Java/SchemaUnionDiscriminatorMissing` | N | An object union has no discriminator. |
| `Java/CollapsedUnionHasRedundantModel` | N | Same issue as the C# collapsed-union diagnostic, for Java and Kotlin. |
| `MCP/NoToolsEnabled` | E | Every MCP tool is switched off; at least one is required. |
| `Method/InvalidBinaryUpload` | E | An upload endpoint is defined incorrectly. |
| `Method/NameNotValid` | E | A method name is invalid. |
| `Method/XStainlessInvalid` | E | An `x-stainless-method` value is invalid. |
| `Method/MatchedMultiplePages` | W | Several pagination schemes match; the extras are ignored. |
| `Method/PaginatedWithoutMatchingScheme` | W | A method is marked paginated but no scheme matches. |
| `Method/ExpectedMatchPaginationScheme` | W | The named scheme does not match the method. |
| `Method/ExpectedNoPagination` | W | A scheme matched unexpectedly; pagination is skipped. |
| `Method/MissingEnvelopeUnwrap` | W | The configured unwrap property is missing, so unwrapping is off. |
| `Method/AmbiguousEnvelopeUnwrap` | W | Several properties match for unwrapping, so it is turned off. |
| `Method/PathNotValid` | W | A path does not start with `/`; the method is skipped. |
| `Method/RequestBodyNotSupported` | W | A GET endpoint has a request body. |
| `Method/XStainlessDuplicate` | W | A duplicate `x-stainless-method` is skipped. |
| `Method/XStainlessAlreadyConfigured` | W | The annotation is ignored because config already defines the method. |
| `Method/XStainlessInvalidSyntax` | W | An endpoint with a malformed `x-stainless-method` is ignored. |
| `Method/OptionalBinaryRequestBody` | N | An optional binary upload body was made required. |
| `Method/PathHasRepeatedComponent` | N | A path repeats a component, which is probably a mistake. |
| `Method/BodyRootParamUnnamed` | N | Check the fallback name chosen for the body params. |
| `Method/DefinesBaseURLWithMultipleEnvironments` | N | An operation-level server URL overrides every environment. |
| `Model/NotFound` | E | A model's path is missing from the spec and is ignored. |
| `Model/GeneratedNameClash` | E | Generated names clash and may not compile. |
| `Model/DuplicateName` | E | A model name is already taken; the model is skipped. |
| `Model/XStainlessInvalid` | E | An `x-stainless-model` value is invalid. |
| `Model/XStainlessInvalidSyntax` | W | An `x-stainless-model` value is malformed. |
| `Model/ParamsSuffixNameClash` | W | `no_params_suffix` is ignored to avoid a clash. |
| `Model/DuplicateDefinition` | W | A schema declared as two models; the duplicate is ignored. |
| `Model/IsConstant` | N | A single-value schema is a model, so it will not be filled in automatically. |
| `Model/Recommended` | N | A schema should become a model, usually because it is repeated. |
| `Model/NeedsRename` | N | A model name could be improved; a suggestion is given. |
| `Model/IsIndirect` | N | Config points at a `$ref` wrapper that could point to its target directly. |
| `Name/Collision` | W | A generated name in some language may be undesirable. |
| `Name/NotSnakeCase` | N | A config name is not snake_case. |
| `Name/Renamed` | N | Names were changed to satisfy language rules. |
| `OAS/ReferenceNotFound` | E | A `$ref` target is missing from the spec. |
| `OAS/NotValid` | E | Invalid spec content at a path. |
| `OAS/InvalidExample` | N | An example does not match its schema. |
| `OAS/InvalidUnionExample` | N | An example matches no union variant. |
| `OAS/InvalidDefault` | N | A default does not fit its schema and is ignored. |
| `Operation/PathTemplateVariableMissingParameter` | W | A path template variable has no parameter. |
| `Pagination/MissingProperty` | E | The field for a purpose cannot be inferred because more than one candidate exists. |
| `Pagination/UnsupportedPurposePlacement` | E | A purpose is set somewhere other than an object property. |
| `Pagination/UnsupportedItemsSchemaType` | E | The items field is not an array. |
| `Pagination/UnusedPurposeConfig` | E | A purpose is declared but never used. |
| `Pagination/DuplicatePurpose` | E | A purpose is declared more than once. |
| `Pagination/ExpectedItemsToBeObject` | E | The paginated items are not objects. |
| `Pagination/ExpectedHasNextPageToBeBoolean` | E | `has_next_page` is not a boolean. |
| `Pagination/DuplicateName` | W | Two schemes share a name; the duplicate is ignored. |
| `Pagination/NotConfigured` | N | No pagination is configured; confirm the API returns no pages. |
| `Parameter/SchemaTypeNotValid` | E | A path param has an unsupported type. |
| `Parameter/MissingBrackets` | E | An array query param lacks the `[]` suffix that other array params use. |
| `Parameter/NotFound` | W | An unknown name in `positional_params` is ignored. |
| `Parameter/NotValid` | W | A parameter is invalid; the reason is given. |
| `Parameter/DuplicateNames` | W | Duplicate params were renamed. |
| `Parameter/ShadowedName` | W | A param is dropped because a `name[]` variant shadows it. |
| `Parameter/BracketsFormatNotSet` | W | A `name[]` param is present but the brackets array format is not set. |
| `Parameter/MissingName` | W | A param without a name is ignored. |
| `Parameter/MissingSchema` | W | A param without a schema defaults to string. |
| `Parameter/InvalidLocation` | W | A param with an invalid `in` is ignored. |
| `Parameter/Duplicate` | W | A duplicate param is ignored. |
| `Parameter/NameHasBrackets` | N | A trailing `[]` was removed from the SDK name. |
| `Parameter/PathIsOptional` | N | Optional path params are unsupported and treated as required. |
| `Parameter/PathIsNullable` | N | Nullable path params are unsupported. |
| `Parameter/PathTemplateVariableMissing` | N | A path param has no template variable and is ignored. |
| `Parameter/HeaderIsNullable` | N | Nullable header params are unsupported. |
| `Path/RepeatedTemplateVariable` | N | A path repeats a template variable. |
| `Php/UnnamedType` | N | PHP could not choose a meaningful type name, so a placeholder is used. |
| `Python/PackageNameNotAllowed` | E | The Python package name is invalid. |
| `Python/RequestParamShadowsDefault` | E | A param shadowed a request option and was renamed. |
| `Python/PyPiPackageNameDeprecated` | W | `publish.pypi.package_name` is deprecated; use `project_name`. |
| `Python/PublishingWithoutOIDC` | W | PyPI publishing does not use trusted (OIDC) publishing. |
| `Python/DuplicateDeclaration` | W | Two Python types have the same name. |
| `Python/NameNotAllowed` | N | A name is not allowed in Python. |
| `Readme/MissingStreamingSnippet` | W | Streaming is configured but there is no streaming README example. |
| `Readme/MissingPaginationSnippet` | W | Pagination is configured but there is no pagination README example. |
| `ReadmeExample/CustomConfigNotValid` | E | A custom example check is misconfigured (`run_check_in_path` has no path). |
| `ReadmeExample/MethodNotPaginated` | W | The pagination example uses a method that is not paginated. |
| `ReadmeExample/MethodNotStreaming` | W | The streaming example uses a method that does not stream. |
| `ReadmeExample/MissingNestedParam` | W | The nested-params example has no nested object; an alternative is suggested. |
| `ReadmeExample/MissingParam` | N | An example omits a required param. |
| `ReadmeExample/InvalidParameter` | N | An example value does not match its schema. |
| `ReadmeExample/ReadOnlyProperty` | N | An example sends a read-only property. |
| `ReadmeExample/UnknownProperty` | N | An example passes a param the method does not have. |
| `ReadmeExample/UnknownResponseProperty` | N | `response_property` is not on the response. |
| `Reference/NotFound` | E | A reference cannot be resolved. |
| `Reference/NotASchema` | E | A reference resolves to something that is not a schema. |
| `Resource/NotFound` | E | A resource path is missing from the config. |
| `Resource/HasEmptyName` | E | A resource name is empty or blank. |
| `Resource/HasConflict` | E | A resource name conflicts with another. |
| `Response/TypeNotObjectForEnvelope` | E | Envelope unwrapping is set but the response is not an object. |
| `Response/UnsupportedHeaderType` | E | A response header schema is not a primitive type. |
| `Response/UnsupportedContentType` | N | A response content type is unsupported. |
| `Response/SchemaTypeNotValidForText` | N | A text content type has a schema that is not a string. |
| `Ruby/PaginationTypeUnsupported` | E | Ruby does not support this page type yet. |
| `Ruby/UnexpectedParams` | E | Ruby cannot generate a method for these params. |
| `Ruby/UnimplementedType` | W | Ruby passes this type through untyped. |
| `Ruby/MultipleNamedModelsInIntersection` | W | Ruby supports only one named model per intersection. |
| `Ruby/DuplicateEnumName` | W | Enum members collide in Ruby and were renamed. |
| `Ruby/UnnamedType` | N | Ruby uses a placeholder type name. |
| `Ruby/NameShadowedBuiltin` | N | A method was renamed so it does not shadow a Ruby builtin. |
| `Ruby/NameNotAllowed` | N | An illegal Ruby identifier was renamed. |
| `Schema/InconsistentEnumMembers` | E | Enum members have different types. |
| `Schema/RecursiveMustBeModel` | E | A recursive schema that is not a model is ignored. |
| `Schema/DirectlyReferencesSelf` | E | A schema that is its own `$ref` is ignored. |
| `Schema/ExternalReference` | E | A `$ref` points outside the spec (a file or URL) and cannot be resolved. |
| `Schema/TypeNotValid` | E | The schema type is unsupported. |
| `Schema/CannotInferEnumMemberName` | E | No valid name can be made for an enum member in some language. |
| `Schema/PropertyNameCollision` | E | Two properties render to the same name in some language. |
| `Schema/EnumIsAmbiguous` | W | An enum that contains only `null` is ignored. |
| `Schema/ConstEnumHasMultipleMembers` | W | `x-stainless-const` on a multi-member enum is ignored. |
| `Schema/TypeMissing` | W | No type can be inferred. |
| `Schema/PatternNotValid` | W | An invalid regex pattern is ignored and may break tests. |
| `Schema/EnumDescriptionNotValid` | W | An enum description is malformed; the reason is given. |
| `Schema/CannotInferName` | W | A schema got a placeholder name. |
| `Schema/CannotInferUnionVariantName` | W | A union variant got a placeholder name. |
| `Schema/DeprecationMessageWithoutDeprecation` | W | A deprecation message is set but the schema is not deprecated. |
| `Schema/ConstAndEnumMismatch` | W | `const` and `enum` disagree; the outcome is stated. |
| `Schema/DiscriminatedUnionVariantMissingProperty` | W | A variant lacks the discriminator property. |
| `Schema/ObjectHasNoProperties` | N | An object has no type information. |
| `Schema/EnumHasOneMember` | N | Confirm that a one-member enum is intended. |
| `Schema/DeprecatedWithoutMessage` | N | A schema is deprecated but has no message. |
| `Schema/StringFormatNotSupported` | N | A string format is unsupported. |
| `Schema/ArrayMissingItems` | N | An array has no `items`. |
| `Schema/IsAmbiguous` | N | A schema has no type. |
| `Schema/EnumMemberTypeNotValid` | N | An enum member is not a primitive. |
| `Schema/EnumDuplicateMembers` | N | An enum repeats members. |
| `Schema/MultipleEnumMemberTypes` | N | Enum members have mixed types; `anyOf` is likely intended. |
| `Schema/RequiredPropertyNotDefined` | N | `required` names properties that are not defined. |
| `Security/SchemeNotFound` | E | A referenced security scheme does not exist. |
| `Security/InvalidSchemeRole` | E | An `auth.role` is not valid for the scheme. |
| `Security/DigestAuthNotSupported` | W | Digest auth is skipped on targets that do not support it. |
| `Security/SchemeNotValid` | W | An invalid security config is skipped. |
| `Security/MissingConfiguration` | N | No valid root `security` exists, so the SDKs have no auth. |
| `Sql/TooManyFunctionArgs` | W | A SQL function would exceed PostgreSQL's 100-argument limit and is not generated. |
| `Streaming/UnsupportedParamsStructure` | E | A streaming method's params are a union, which is unsupported. |
| `Streaming/DuplicateFallthroughEvents` | W | More than one fallthrough handler exists, so all are ignored. |
| `Streaming/ConflictingEventTypeHandling` | W | Several handlers share an event type, so all are ignored. |
| `Streaming/CannotInferParamsName` | N | No params type name can be inferred, so a default is used. |
| `Terraform/ResourceCannotBeInferred` | E | A Terraform resource cannot be built. |
| `Terraform/ResourceHasAmbiguousProperties` | E | A resource has untyped properties. |
| `Terraform/UnknownInUnion` | E | A union variant with an undefined type is skipped. |
| `Terraform/UnsupportedAttributeRendering` | E | An attribute type cannot be rendered as a positional Go SDK param, so it is skipped. |
| `Terraform/UnsupportedRequest` | W | A method's request type is unsupported. |
| `Terraform/UnsupportedResponse` | W | A method's response type is unsupported and ignored. |
| `Terraform/UnsupportedDeleteBehaviorUnspecified` | W | There is no delete operation and `unsupported_delete_behavior` is not set. |
| `Terraform/ResourceHasNamingCollision` | W | A property name collides with another attribute. |
| `Terraform/DataSourceAttributeTypeMismatch` | W | Request and response types differ, so the request type is used. |
| `Terraform/UnsupportedQueryType` | W | A query property type is unsupported in Terraform. |
| `Terraform/XStainlessAlwaysSendInvalid` | W | `x-stainless-terraform-always-send` is not allowed here and is ignored. |
| `Terraform/XStainlessConfigurabilityInvalid` | W | The configurability value is not one of the four allowed values. |
| `Terraform/XStainlessCollectionInvalid` | W | `x-stainless-collection-type` is not allowed here and is ignored. |
| `Terraform/PotentiallyConfusingPaginationAttribute` | N | A property looks like a pagination field that should be hidden. |
| `Transform/Failed` | E | A transform command failed. |
| `Transform/Useless` | N | A transform changed nothing and can be removed. |
| `TypeScript/NpmPackageNameNotValid` | E | The npm package name is invalid. |
| `TypeScript/PublishingWithoutOIDC` | W | npm publishing does not use trusted (OIDC) publishing. |
| `Unsupported/WebSocketEventVariantIsNotAnObject` | W | A WebSocket event variant that is not an object is skipped. |
| `Unsupported/WebSocketEventDiscriminatorValue` | W | A discriminator value that is not a string produces no types. |
| `Unsupported/SkipAndOnly` | W | Both `skip` and `only` are set; only `skip` applies. |
| `Unsupported/StubMethod` | N | Stub methods are unsupported for a language. |
| `Unsupported/WebhookUnwrap` | N | Webhook-unwrap tests are unsupported for a language. |
| `Unsupported/WebSocketMethod` | N | WebSocket methods are unsupported for a language. |
| `WebSocket/EventSchemaIsNotAUnion` | E | An event schema is not a union, so no event types are generated. |
| `WebSocket/EventSchemaIsNotADiscriminatedUnion` | E | An event union has no discriminator. |
| `WebSocket/MultipleMethodsOnResource` | E | A resource has more than one WebSocket method. |
| `WebSocket/EventMissingDiscriminator` | W | An event without the discriminator property is skipped. |
| `WebSocket/EventDiscriminatorNotAnEnum` | W | An event whose discriminator is not an enum is skipped. |
| `WebSocket/DependenciesRequiredButNoEndpoints` | W | WebSocket dependencies are required but there are no WebSocket endpoints. |
| `Webhook/OASWebhooksMissing` | E | The spec has no `webhooks` section, so the unwrap method is skipped. |
| `Webhook/OperationNotFound` | E | An event type names a webhook operation that does not exist. |
| `Webhook/UnsupportedContentType` | E | A webhook operation has no JSON body. |
| `BootstrapCommandError` | F | The bootstrap command failed after generation. |
| `FormatterCommandError` | F | The formatter failed after generation. |
| `FatalError` | F | Unexpected generator failure. |
| `UserGeneratedFatalError` | F | The build failed because of a config or spec error. |
| `OpenAPISpecFatalError` | F | The spec cannot be parsed. |
| `MissingDependencySDK` | F | A target depends on another SDK that is not configured; for example, Terraform and CLI need Go. |
| `NoHTTPMethodFound` | F | No endpoints are configured, so there is nothing to generate. |
| `InvalidInternalState` | E | Internal generator error; retry. |
| `BuildCommandError` | E | A build command failed and generation stopped. |
| `LinterCommandError` | E | The linter reported issues. |
| `TestCommandError` | E | The tests reported an error. |
| `LinkCommandError` | E | A link step failed. |
| `UnlinkCommandError` | E | An unlink step failed. Its message duplicates the link error's. |
| `InvalidInternalStateWarning` | W | Something unexpected happened, but the output is still correct. |

### Open items (UNCONFIRMED)

- **Missing codes.** [D] may not list every code the generator emitted. Codes seen only in real build logs
  were not collected.
- **Unexplained keys.** `run_check_in_path` and `no_params_suffix` appear only inside diagnostic messages. Their
  config shape is unknown.
- **Link commands.** The exact meaning of the `Link` and `Unlink` command steps is not documented.

<!-- source: 03-stainless-reference/docs-platform.md -->

## Docs platform

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page covers the documentation products Stainless offered:

- the Astro-based **Stainless Docs Platform**, with its SDKJSON-driven API reference;
- **code samples** written back into the OpenAPI spec for third-party docs tools.

The owning stainlex features are [F45](../02-spec/f45-docs-site.md) and [F36](../02-spec/f36-code-samples.md).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [DP] | https://www.stainless.com/docs/docs-platform/ |
| [DQ] | https://www.stainless.com/docs/docs-platform/quickstart/ |
| [DH] | https://www.stainless.com/docs/docs-platform/hosting-and-deploys/ |
| [DS] | https://www.stainless.com/docs/docs-platform/advanced/custom-sdk-json/ |
| [DC] | https://www.stainless.com/docs/docs-platform/customization/ai-chat/ |
| [DA] | https://www.stainless.com/docs/docs-platform/customization/analytics/ |
| [DD] | https://www.stainless.com/docs/docs-platform/customization/custom-domain/ |
| [PS] | https://www.stainless.com/docs/docs-platform/project-structure/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |
| [GR] | https://www.stainless.com/docs/openapi/generate-repo/ |
| [PR] | https://www.stainless.com/pricing |
| [SC] | https://scalar.com/resources/stainless-wind-down (written by a competitor) |

---

### Stainless Docs Platform

#### What it is
- **A site you own.** Each docs site is a complete Astro project that belongs to the customer. Stainless's
  integration `stainlessDocs` lives in the `@stainless-api/docs` package [DP][DS].
- **Status.** The platform was in public beta, and its APIs could still break before 1.0 [DP]. The public beta
  began in 2026-03, per the changelog ([raw 07](../99-method/raw/07-reference-research.md)).
- **Where the repo lives.** The site's repository was created in `stainless-sdks`. At the wind-down, customers
  had to fork it out and take over CI, hosting and the domain themselves [SC].

#### API and SDK reference
- **SDKJSON.** The reference is generated from **SDKJSON**, a description of each SDK's public surface built
  from the spec and `stainless.yml` [DS].
- **Per-language pages.** Each language gets its own page, with language-specific signatures, parameters,
  return types and types. Readers can switch language. There is also a full HTTP reference with curl
  snippets [DP].
- **Sidebar.** `generateAPIReferenceItems()` builds the reference sidebar [DS].
- **Custom generation.** SDKJSON generation can be overridden with a custom `generateSDKJSON` hook, or by
  loading files from disk with `fileSystemSDKJSONLoader`. This removes the need to call the Stainless API [DS].
- **Live preview.** The local dev server watches the spec and config and regenerates the reference while
  you edit [DP].

#### Guides and authoring
- **Formats.** Guides can be written in Markdown, MDX or Markdoc, under `src/content/docs/` [PS][DP].
- **Components.** A component library is provided. Starlight components and plugins are compatible but
  experimental [DP].
- **Extras.** Variables and shared data, Markdown partials, a logo, styles and fonts (Geist by default),
  Open Graph images, and navigation, tabs and routing ([llms.txt page list](https://www.stainless.com/docs/llms.txt)).

#### Search and AI
- **Search index.** The index is built from SDK metadata rather than by scraping HTML. Results can be
  filtered by language and narrowed by resource, method, type or property [DP].
- **Algolia.** Optional, configured with keys in the hosting project [DH].
- **Chat widget.** A RAG "chat widget" sits in the bottom-right corner. The customer supplies the backend
  handler [DC][DP].
- **Markdown for LLMs.** Every page has an LLM-friendly Markdown version at its URL plus `.md` [DP].
- **llms.txt.** Whether customer sites generated an `llms.txt` is UNCONFIRMED: [raw 03](../99-method/raw/03-platform-and-workflow.md)
  claims they did, but the docs-platform pages do not say so.

#### Hosting
- **Stainless hosting.** Sites were hosted on a `*.stldocs.app` subdomain on Cloudflare, rebuilt on every
  push. They could have a custom domain [DP][DD], and Stainless served a `robots.txt` on `stldocs.app`
  hosts [DH].
- **Self-hosting.** Fork the repo and deploy it to Cloudflare Pages, Vercel, Netlify, GitHub Pages or any other
  static host. Cache headers need tuning on hosts other than Cloudflare [DH].
- **Analytics.** GA4, Google Tag Manager, Plausible, Fathom, Clicky, Matomo, or any other provider [DA].
- **Plan-gated features.** The pricing page lists these docs features with plan-dependent availability [PR]:
  custom domain, AI Markdown rendering, custom JS/CSS, a complete component library, Git as the source of
  truth, AI chat, password-protected docs, and removing "powered by Stainless". The tier for each feature is
  UNCONFIRMED; see [pricing](pricing-and-tiers.md).

### Third-party docs integrations and code samples

- **Snippet output.** `openapi.code_samples` writes SDK usage snippets into a **decorated spec** [DI]:

  | Provider value | Extension written |
  |---|---|
  | `mintlify`, `gitbook`, `bump.sh`, `redocly`, `x-codeSamples` | `x-codeSamples` |
  | `readme` | `x-readme.samples-languages` |
  | `stainless` | `x-stainless-snippets` |

- **Languages.** `openapi.code_sample_languages` picks the languages. By default every configured target is
  on, and curl and PowerShell are off ([config reference](config-reference-readme-openapi-settings.md)).
- **Delivery.** The decorated spec reaches the docs tool in one of three ways [DI][GR]:
  - the GitHub Action output `documented_spec_path`;
  - a hosted, auto-updating "documented spec URL", turned on under Release, then Setup OpenAPI publishing;
  - the [OpenAPI target](targets/openapi.md) repo, which writes `openapi.with-code-samples.yml` and
    `openapi.with-transforms.yml`.
- **Per-provider guides.** Stainless had dedicated guides for ReadMe, Mintlify, GitBook and Bump.sh [DI].
- **Overrides.** Hand-written snippets in `x-stainless-snippets` and `x-stainless-examples` replace the
  generated ones ([OpenAPI extensions](openapi-extensions.md)).

### What disappears with the wind-down

- **Hosting.** `*.stldocs.app` hosting and the Stainless-run build and deploy pipeline [SC].
- **The Stainless API behind SDKJSON.** Stainlex generates SDKJSON locally instead.
- **Stainless-hosted search and docs APIs.** This includes the docs API behind the MCP docs-search tool
  ([MCP](targets/mcp.md)).

### Open items (UNCONFIRMED)

- The SDKJSON file format. No public schema was found.
- The `llms.txt` support mentioned above.
- Password-protected docs and their plan tier.
- How the AI chat backend contract was versioned.

<!-- source: 03-stainless-reference/editions.md -->

## Editions

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records Stainless's edition mechanism, which let users opt in to
breaking changes one dated step at a time, and what every documented edition changed.

Stainlex's implementation is [F3](../02-spec/f03-editions.md), following principle
[P9](../01-principles/principles.md).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |
| [TS] | https://www.stainless.com/docs/sdks/typescript/ |
| [PY] | https://www.stainless.com/docs/sdks/python/ |
| [GO] | https://www.stainless.com/docs/sdks/go/ |
| [PIN] | https://www.stainless.com/docs/enterprise/pin-sdk-versions/ |

### The mechanism

- **Purpose.** An edition is a dated opt-in to changes that break backward compatibility, such as a new
  default or a renamed property. Each edition includes every change up to its date [E].
- **Two kinds.**
  - The **top-level** `edition` (for example `2026-01-30`) covers config and cross-language behaviour.
  - A **language edition** sits inside a target (for example `targets.typescript.edition:
    typescript.2025-10-10`) and covers that target writer only [E].
- **Default is the oldest.** When an `edition` is missing, Stainless uses the oldest available edition, at the
  top level and in every target alike [E].
- **No cascade.** A top-level edition does not flow down into targets. A target without its own `edition`
  gets the oldest language edition [E].
- **Independent adoption.** The top-level and language editions need not match, and targets need not match
  each other, so they can be adopted one language at a time. Stainless sometimes released language editions
  with no top-level counterpart [E].
- **Per-setting opt-outs.** Each breaking default can be switched back off individually (listed below).
- **Unknown values are rejected.** An unknown value raises `Config/UnknownEdition`, an Error
  ([diagnostics](diagnostics-catalogue.md)).
- **Not the same as pinning.** Generator pinning is a separate, Enterprise-only Studio setting that freezes
  the generator version itself [PIN] ([pricing](pricing-and-tiers.md)).

### Top-level editions

| Edition | What changed | Opt-out | Source |
|---|---|---|---|
| `2025-10-08` | The first edition, describing the original behaviour. Used whenever `edition` is absent. | — | [E] |
| `2025-10-10` | A placeholder with no functional change. Stainless made it the default for **new** projects. | — | [E] |
| `2026-01-30` | Per-endpoint security on by default. The SDK sends only the auth schemes allowed by the operation's own `security`, not every configured credential. | `settings.per_endpoint_security: false` | [E] |
| `2026-02-23` | Union variants take their name from the schema `title` before its `#/components/schemas` name. Variants that are models, or that set `x-stainless-variantName`, are unaffected. | `prefer_title_over_refnames: false` (top-level key) | [E] |
| `2026-05-06` | Turns on the V2 OpenAPI normaliser. It fixes V1 bugs: changed meaning, inconsistent simplification, duplicated types caused by inlining, dropped intersection members, orphaned diagnostic locations, and generic metadata winning over specific. It can produce breaking changes. | `settings.normalizer: v1` | [E], [S] |

**Order of variant naming from `2026-02-23`** [E]:

1. model name
2. `x-stainless-variantName`
3. `title`
4. `#/components/schemas` name
5. a generic `UnionVariantN`

Before this edition, steps 3 and 4 were the other way round.

**Discrepancy:** the `edition` enum in [R] stops at `2026-02-23`. The value `2026-05-06` appears only in [E]
and the schema [S].

### Language editions

| Edition | What changed | Opt-out / related key | Source |
|---|---|---|---|
| `typescript.2025-10-08` | Initial TypeScript edition and the default. | — | [TS] |
| `typescript.2025-10-10` | Build package manager changes from yarn to pnpm. | `targets.typescript.options.package_manager` | [TS], [S] |
| `node.2025-10-08` | Only edition of the deprecated `node` target. | — | [R] |
| `python.2025-10-08` | Initial Python edition. | — | [PY] |
| `python.2025-11-20` | Default package manager changes from Rye to uv. uv is a prerequisite for PyPI OIDC publishing. | `targets.python.options.use_uv` | [PY], [R] |
| `go.2025-10-08` | Initial Go edition. It is the only one the Go page describes. | — | [GO] |
| `go.2026-2-3` | Listed in the [R] enum (the date is written this way in the source). Changes UNCONFIRMED. | — | [R] |
| `go.2026-03-10` | Listed in the [R] enum. Changes UNCONFIRMED. | — | [R] |
| `go.2026-04-15` | Makes `nullable_map_items` default to true, so pointers are used for nullable map and array items. Any other changes are UNCONFIRMED. | `targets.go.options.nullable_map_items` | [R] |
| `java.2025-10-08`, `kotlin.2025-10-08`, `ruby.2025-10-08`, `php.2025-10-08`, `csharp.2025-10-08` | The initial, and only, edition for each language. | — | [R] |
| `terraform.2025-10-08`, `cli.2025-10-08`, `openapi.2025-10-08` | The initial, and only, edition for each target. | — | [R] |
| `sql.2025-12-08` | The initial, and only, SQL edition. | — | [R] |

The MCP server has no editions of its own: it follows the TypeScript target's edition. See
[MCP](targets/mcp.md).

### What stainlex keeps

- **Same edition strings, same defaults.** A `stainless.yml` that names an edition gets that edition's
  behaviour. One that names none gets the oldest behaviour ([P9](../01-principles/principles.md)).
- **Opt-outs read the same way.** Every opt-out key listed above is honoured. Generator pinning is free in
  stainlex ([P10](../01-principles/principles.md)).

### Open items (UNCONFIRMED)

- **Go editions.** What `go.2026-2-3` and `go.2026-03-10` change, and the full content of `go.2026-04-15`. No
  Stainless page or changelog entry describes them.
- **Go V3.** The config reference mentions a "Go V3" generator in passing ([config reference](config-reference-targets.md)).
  Nothing else documents it.
- **`settings.normalizer`.** Whether it accepts values other than `v1` (for example `v2` on an older edition).
- **Later editions.** Whether Stainless shipped any further editions after the 2026-05-18 wind-down.
- **The four v2 fixes no source pins (researched 2026-11-02).** The `2026-05-06` entry lists the fixes:
  - changed meaning;
  - inconsistent simplification;
  - dropped intersection members;
  - orphaned diagnostic locations.

  It gives no before-and-after output for any of them. The public adoption diffs found were turbopuffer's
  "normalizer v2 while keeping Query inlined" commits. Each one bundles a config change with the switch,
  so none of them isolates one of the four. These differences, and the kind of v1 union merging, remain
  UNCONFIRMED. See [raw evidence 09](../99-method/raw/09-m1b-research.md) and
  [open questions](../06-decisions/open-questions.md) Q11.
- **Union variant naming (confirmed 2026-11-02).** The `2026-02-23` example falls back to the placeholder
  `UnionVariant0`, so the numbering is 0-based. Its TypeScript example re-cases the title `CustomerPOBox`
  as `Address.CustomerPoBox`.

<!-- source: 03-stainless-reference/go-output-observed-v1-10.md -->

## Go output observed (v1, part 10): v1 pages

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[9](go-output-observed-v1-9.md). The keys L and K, the citation form and the provenance rule of part 1 apply.
Everything is paraphrased, and nothing from these repositories was executed.

Task 464-P writes the three v1 page forms that a pinned v1 SDK shows whole, and refuses every other form.

### What the pins show

| Shape | Citation |
|---|---|
| L's `cursor_id` page: `Data []T` and `HasMore bool` (`api:"required"`), `JSON` with its `cursorPageJSON` metadata, private `cfg` and `res`, `UnmarshalJSON` and `RawJSON` | L packages/pagination/pagination.go:14-35@008aeaf |
| Its `GetNextPage`: stop on an empty page, then on a present, false `HasMore`, then send the last item's id, read by reflection on its field, as `starting_after` | L packages/pagination/pagination.go:37-69@008aeaf |
| `SetPageConfig`, and the auto-pager with `page`, `cur`, `idx`, `run` and `err`, `New<Page>AutoPager`, `Next`, `Current`, `Err` and `Index` | L packages/pagination/pagination.go:71-121@008aeaf |
| K's top-level next-cursor page: `NextCursor string` and the items, no `has_more`; `GetNextPage` stops on an empty cursor, else sends it in the query. K's parameter is nested, sent as the dotted key `query_options.cursor`, while the method's own param is the object `query_options` | K packages/pagination/pagination.go:255-354, 289@4b86a0d; K providerslack.go:214@4b86a0d |
| K's nested next-cursor page: the cursor in a `page_info` struct field typed `<Page>PageInfo`, a v1 response struct with its own metadata, declared before the page; `GetNextPage` reads `r.PageInfo.After` | K packages/pagination/pagination.go:13-133@4b86a0d |
| A v1 paged method: `var raw`, the options merged, `WithResponseInto(&raw)` prepended, `NewRequestConfig`, `Execute`, then `SetPageConfig`; `<Method>AutoPaging` wraps it in the page's auto-pager | L card.go:92-112@008aeaf; K providerslack.go:52-76@4b86a0d |

### What is written, and its basis

- **The three forms**, each in the query, with no `continue_on_empty_items`, no header and no top-level array:
  - a `cursor_id` scheme whose request is only `next_cursor_id_param` and whose response is only the items,
    `has_next_page` and `cursor_item_id` (L's page);
  - a `cursor` scheme whose request is only a top-level `next_cursor_param` and whose response is only the items and a
    top-level `next_cursor_field` (K's top-level page);
  - the same with the cursor inside a top-level object field that holds nothing else (K's nested page).
- **The fields** are written in config order. `api:"required"` comes from the pagination block's `required`. That
  this is where L's tag comes from is **UNCONFIRMED**, because lithic's config is not pinned.
- **The page's name** is the scheme's name in PascalCase, as on v2, and the struct holder is the page's name plus its
  field's (`EntriesCursorPageInfo`). Both are **UNCONFIRMED**: the naming rule is config-driven.
- **The paged method** is the shared one: v1 merges with L's `slices.Concat` (task 455). K's older
  `append(r.Options[:], opts...)` is a vintage difference, not written.

### What stays refused (phase 3)

- A next cursor with `has_next_page` (`basic`'s `cursor_page`): K shows a next cursor only without `has_more`, and L
  shows `has_more` only with `cursor_id`.
- **A nested request parameter (K's `query_options.cursor`).** K sends it as the dotted key, but its method's own
  param is the object `query_options`, a query object v1 does not write. The SDK model pages a method only when the
  method's own param has the leaf's name. So the dotted key would follow a first request that sent `cursor`, which is
  a form no pin shows.
- A request or response field no form names (no purpose), and an item id nested in the item.
- A backward `cursor_id` cursor (`ending_before`), a body-located cursor, cursor_url, offset, page_number, a
  top-level-array fake_page and `continue_on_empty_items`: no v1 pin shows any of them.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [9](go-output-observed-v1-9.md).
- [F13](../02-spec/f13-pagination.md), [F23](../02-spec/f23-go.md) and the
  [M5 Go plan, tasks 2](../07-implementation/phase-2/m5-go-plan-tasks-2-v1.md) (task 464-P).

<!-- source: 03-stainless-reference/go-output-observed-v1-11.md -->

## Go output observed (v1, part 11): formats and maps

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[10](go-output-observed-v1-10.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), K (knock-go) and
O (OneBusAway go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from these repositories was executed. Each spec line cited is in the pinned spec the SDK was generated from
(`hypeman-ebac6953`, `anthropic-04225437`, `onebusaway-c42d3d0a`).

Task 636 (M7 fix round 1, Go part A) writes the formats and maps the three Go parity fixtures use, read from the
lines below. The rule is `goFormats` (`packages/targets/go/src/constants/go-formats.constant.ts`) and
`GoTypeService.toMapType`.

### Formats

| Shape | Citation |
|---|---|
| `integer`/`int64` is `int64` with no `format` tag: a required and a nullable response field, and a required JSON body field (v2) | H resource.go:149, build.go:125, resource.go:199@8dd4897 (spec hypeman-ebac6953-openapi.yml:1966-1968, 2022-2024) |
| `int64` in the query is `param.Field[int64]` with no tag (v1) | O tripsforlocation.go:364@f279718 (spec onebusaway-c42d3d0a-openapi.yml:701-706) |
| `integer`/`int32` is `int64` with no tag (v1) | O scheduleforstop.go:208@f279718 (spec :2466-2468) |
| `number`/`double` is `float64` with no tag: a response field (v2), a required query field (v1) | H resource.go:324@8dd4897 (spec :1864-1866); O arrivalsanddeparturesforlocation.go:438@f279718 (spec :480-486) |
| `number`/`float` is `float64` with no tag (v1) | O tripsforlocation.go:360@f279718 (spec :657-663) |
| `string`/`date-time` is `time.Time` tagged `format:"date-time"` after `json` and `api`: required, nullable (not a pointer) and optional response fields (v2) | H build.go:115, 123, 214@8dd4897 |
| `string`/`date` is `time.Time` tagged `format:"date"`: a response field, a JSON body field and a query field (v1) | L authrulev2.go:9786, externalbankaccount.go:1324@008aeaf; O scheduleforroute.go:215@f279718 |
| `string`/`byte` stays `string` tagged `format:"byte"`: a response field and a required params field (v2) | A message.go:135, 109@80df704 |
| No field of the five pins carries a `format` tag for an integer or a number | the `format:"…"` tags of H, A, L, K and O's non-test files: `binary`, `byte`, `date`, `date-time`, `uri`, `uuid` only |

**Written, and its basis.**
- One table for both surfaces: each format's Go type, whether it keeps its tag, and the surfaces a pin shows it on.
  `uuid` (v1, part 4) and `date-time` (v1, part 4) were already written on v1; `binary` keeps its tag on the multipart
  file field (part 6).
- A v2 params field takes an untagged format in any form (an optional `int64` is `param.Opt[int64]`, as an unformatted
  integer is, H build.go:253@8dd4897), and a tagged format only as a required, non-nullable `string` in a JSON body (A's
  `byte`).
- The runtime already reads the tags: `apijson`, `apiquery` and `apiform` of both vendored runtimes encode a
  `time.Time` by its `date-time` or `date` tag.

**Still refused (no pin).**
- On v2: a `time.Time` params field (H and A write `date-time` only in responses), an optional or query field with a
  format tag, and `int32`, `float` and `date` (no v2 pin writes one from a spec).
- On v1: `byte` and `uri` (L shows both, not written yet), and any format on a list's items (L's `[]string` of `uuid`
  items).
- Every other format.

### Maps

| Shape | Citation |
|---|---|
| A schema with only `additionalProperties` is `map[string]T` at each use, with no declaration: H's spec declares `Tags` (`maxProperties: 50`, string values) and H has no `type Tags` | H build.go:138@8dd4897; spec hypeman-ebac6953-openapi.yml:102-112 |
| A response field: `Tags map[string]string \`json:"tags"\``; a map of `int64` values | H build.go:138, instance.go:695@8dd4897 (spec :1120-1128) |
| A JSON body field: `json:"tags,omitzero"`, with `omitzero` as for any non-bare type | H device.go:195@8dd4897 |
| A query field: `query:"tags,omitzero" json:"-"`, sent by the struct's nested format | H build.go:299-309@8dd4897 |
| v1: a response map, required or nullable; a JSON body field `param.Field[map[string]string]` | L transaction.go:449, authrulev2.go:4657, 6281, transactionmonitoringcase.go:717@008aeaf |

**Written, UNCONFIRMED** (each a composition of pinned rules; *dated 2026-12-05, task 636 fix round 1*):
- map values of `bool` and `float64` (a plain or `double` number), and on v1 of `int32` and `float`: the surface's
  pinned scalar rule (formats above) inside the pinned map rule; only `string` and `int64` values are pinned;
- a required or nullable map on v2: v2's pinned field tags (H build.go:115, 123@8dd4897) on L's required and nullable
  v1 maps (L transaction.go:449, authrulev2.go:6281@008aeaf); every H map field is optional;
- object constraints change no Go type: H pins `maxProperties` only (`Tags`); `minProperties` is unpinned.

**Still refused (no pin).** Nullable values (`nullable_map_items`); values with a tagged format, objects or declared
models (H's `credentials`, a map of inline objects, is refused with inline objects); properties beside
`additionalProperties`; a list of maps (`[]map[string]T`: no L, O or K field, and v2 lists take no object items); a v1
map in the query string; a map in a multipart body or a header.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [10](go-output-observed-v1-10.md).
- [F23](../02-spec/f23-go.md); [output parity](../04-migration/output-parity.md).

<!-- source: 03-stainless-reference/go-output-observed-v1-12.md -->

## Go output observed (v1, part 12): inline objects on v2

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[11](go-output-observed-v1-11.md). The key H (hypeman-go), the citation form and the provenance rule of part 1 apply.
Everything is paraphrased, and nothing from the repository was executed.

Task 636 part B (M7 fix round 1) writes the v2 inline objects H shows. The rule is
`ResponseTypeService.toInlineObjectType`, `ParamTypeService`'s inline-object field rule and the structs
`ResponseStructService` and `ParamStructService` write for them.

### What the pin shows

| Shape | Citation |
|---|---|
| A response field holding an inline object (a `$ref` to an unconfigured schema, or a direct object) is typed `<Owner><Field>`: `GPU InstanceGPU \`json:"gpu"\``, `Network InstanceNetwork \`json:"network"\`` | H instance.go:673, 687@8dd4897 (spec hypeman-ebac6953-openapi.yml:1033-1036, 1068-1069) |
| The inline object's struct is a response struct like a model's, documented with the field's description, declared after its owner's methods, in field order with the owner's inline enums (`InstanceGPU`, then the enum `InstanceHypervisor`, then `InstanceNetwork`) | H instance.go:786-818@8dd4897 |
| A JSON body field holding an inline object is typed `<Params><Field>`, tagged `json:"gpu,omitzero"` | H instance.go:1453, 1462@8dd4897 |
| Its struct is a params struct (`paramObj`, shadow `MarshalJSON`, `UnmarshalJSON`), documented with the field's description and "The property X is required." as a params form is, declared after the params struct's methods in field order with its inline enums | H instance.go:1485-1640@8dd4897 |
| In a JSON body, a nested inline object is named one level down, depth-first after its parent: `InstanceNewParamsNetwork`, then `InstanceNewParamsNetworkEgress`, then `InstanceNewParamsNetworkEgressEnforcement`. H's response inline objects are one level deep: `InstanceNetwork` holds no object | H instance.go:818-848, 1581, 1608, 1627@8dd4897 |
| An enum inside a body inline object is a `string` field documented `Any of …`, with an `apijson.RegisterFieldValidator` in `init()` | H instance.go:1631, 1644-1648@8dd4897 |
| A map of inline objects names its value struct in the singular: `Credentials map[string]InstanceNewParamsCredential` | H instance.go:1444, 1485@8dd4897 |

### What is written, and its basis
- Response and JSON-body inline objects, as the rows above show, with the body's nested objects depth-first.
- **UNCONFIRMED** (compositions of pinned rules, *dated 2026-12-05*; corrected in the B1 review, which found H pins
  nesting for bodies only):
  - A nested inline object inside a response inline object, named `<Owner><Field><Field>` and declared depth-first
    after its parent: the body's nesting rule (H instance.go:1581, 1608, 1627@8dd4897) composed with the response's
    one-level `<Owner><Field>` rule (H instance.go:673, 687@8dd4897).
  - An inline enum inside a response inline object, named and declared like the owner's own: H shows no enum inside
    one.

### What stays refused (F23 (M5))
- A nullable inline object (no pin).
- An enum inside a body inline object: H's `string` plus `init()` validator form is not written yet.
- A map of inline objects: the singular value-struct name has one pin and its rule is UNCONFIRMED.
- An inline object in the query string, a multipart body, or a declared model's params form, and on v1. (*Dated 2026-12-05: v1 response inline objects are written since task 636 B3-v1,
  [part 15](go-output-observed-v1-15.md).*)

### Related
- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [11](go-output-observed-v1-11.md).
- [F23](../02-spec/f23-go.md).

<!-- source: 03-stainless-reference/go-output-observed-v1-13.md -->

## Go output observed (v1, part 13): sub-resources and path fields

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[12](go-output-observed-v1-12.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), the citation form
and the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the repositories was executed.
The sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 636 B2 (M7 fix round 1) writes sub-resources on both surfaces and, on v2, the path parameters a method does not
take positionally. The rules live in `listWrittenResources` and `listPathFields` (`go-written-scope.constant.ts`),
`GoNamingService.toResourceTypePrefix`, `GoServiceRenderer` and `isWrittenPathFieldScope`
(`go-params-scope.constant.ts`).

### What the pins show

#### Sub-resources

| Shape | Citation |
|---|---|
| A resource's service struct holds one field per sub-resource, in config order, named after the sub-resource (`AutoStandby`, `Volumes`, `Snapshots`, `SnapshotSchedule`) and typed by its service | H instance.go:31-37@8dd4897 |
| The parent's constructor builds each sub-service from the same options, `r.Volumes = NewInstanceVolumeService(opts...)` | H instance.go:42-50@8dd4897 |
| On v1 the fields and constructors hold the sub-services by pointer: `Balances *CardBalanceService`, `r.Balances = NewCardBalanceService(opts...)` | L card.go:34-49@008aeaf |
| A sub-resource's service, constructor, params types and file are named from the whole resource path, each name singular, joined: `InstanceVolumeService`, `NewInstanceVolumeService`, `InstanceVolumeAttachParams`, `instancevolume.go` | H instancevolume.go:24, 31, 69@8dd4897 |
| A second level follows the same rule: `beta.messages.batches` is `BetaMessageBatchService` in `betamessagebatch.go` | A betamessagebatch.go:32@80df704 |
| A sub-resource's models are declared in the sub-resource's file: `beta.messages` models in `betamessage.go`, `beta.messages.batches` models in `betamessagebatch.go` | A betamessage.go, betamessagebatch.go@80df704 |
| Only top-level resources are fields of the client | H client.go:19-30@8dd4897 |

#### Path parameters that are not positional (v2)

| Shape | Citation |
|---|---|
| A method with two path parameters takes only the last positionally; the earlier one is a params field, `ID string \`path:"id" api:"required" json:"-"\`` | H instancevolume.go:38, 70@8dd4897 |
| The path field is first in the params struct, ahead of the body fields | H instancevolume.go:69-75@8dd4897 |
| A described path field keeps its description as its doc, and comes before the header fields | A betaskillversion.go:334-341@80df704 |
| The empty checks follow path order, the path field's (`params.ID`) before the positional argument's, each naming its wire name; `fmt.Sprintf` fills the path in path order | H instancevolume.go:39-47@8dd4897 |
| Beside body fields the argument is `params` and is sent | H instancevolume.go:38, 48@8dd4897 |
| With only path fields the argument is `body`, the struct is the path field and `paramObj`, and `nil` is sent | H instancevolume.go:54, 65, 86-89@8dd4897 |
| Beside header fields alone the argument is `params` and `nil` is sent, on a GET and a DELETE | A betaskillversion.go:62-78, 112-128@80df704 |
| A sub-resource method with one path parameter keeps it positional | H instanceautostandby.go:45, instancesnapshot.go:39@8dd4897 |

Which parameters are positional is the SDK model's rule: by default only the last path placeholder, unless the
config's `positional_params` lists more (`MethodParameterService.listDefaultPositionalNames`). The Go writer follows
`isPositional` and does not decide it.

### What is written, and its basis
- Sub-resources on v2 and v1, nested to any depth, as the rows above show. Each is a service and a file of its own,
  and its models are declared in its file.
- v2 path fields, with the argument name and the sent value the rows above pin: beside JSON body fields, beside
  header fields, or alone on a DELETE.
- **UNCONFIRMED** (compositions of pinned rules, *dated 2026-12-05*):
  - A path field alone on a POST is named `body` and sent as `nil`: H's DELETE pin composed with the header-alone
    rule, which names a POST's argument `body` (A betamessagebatch.go:153@80df704).
  - A path field ahead of a required `param.Opt` field: the path-first rule composed with the required-`param.Opt`
    run; no pin shows the two together.
  - Three or more path parameters, two of them fields: the pinned two-parameter rule applied to each field.
- **UNCONFIRMED** (compositions found in review, *dated 2026-12-05*, B3 round): the pins show a path field beside
  JSON body fields only on a POST (H instancevolume.go:48, instancesnapshot.go:61@8dd4897), and beside header fields
  only on a GET or a DELETE (A betaskillversion.go:76, 126@80df704). Two written cases compose the path-field rule
  with the verb's own body or header rule, and no pin contradicts either:
  - a path field beside JSON body fields on a PUT, PATCH or DELETE;
  - a path field beside header fields on a POST.

### What stays refused (F23 (M5))
- A `standalone_api` sub-resource: its types drop the ancestors' names, and no Go pin shows one.
- On v2, a path field beside query fields or a multipart body, or alone on a GET, PUT or PATCH: no pin shows one.
- On v1, any path parameter that is not positional. L keeps both of a method's path parameters positional
  (`Get(ctx, cardToken string, financialTransactionToken string, …)`, L cardfinancialtransaction.go:41@008aeaf),
  which conflicts with H's v2 output; whether L's config lists both is not visible in the cache, so v1 does not
  borrow v2's field form.

<!-- source: 03-stainless-reference/go-output-observed-v1-14.md -->

## Go output observed (v1, part 14): per-method response structs and camelCase wire names

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[13](go-output-observed-v1-13.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), O (OneBusAway
go-sdk), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the
repositories was executed. The sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 636 B3 (M7 fix round 1) writes, on v2, a method's response that no config model declares as the method's own
struct, and splits camelCase wire names before the Go initialisms apply, on both surfaces. The rules live in
`findMethodResponseObject` (`go-method-result.constant.ts`), `ResponseTypeService.toMethodResponse`,
`GoNamingService.toMethodResponseTypeName` and `GoNamingService`'s camel-hump split.

### What the pins show

#### Per-method response structs

| Shape | Citation |
|---|---|
| A response that is a `$ref` to a schema no config model declares (`Health`, hypeman-ebac6953-openapi.yml:2078) is the method's own struct, `HealthCheckResponse`, which the method returns (`res *HealthCheckResponse`) | H health.go:36, 43@8dd4897 |
| Its fields, `JSON` metadata, `RawJSON` and `UnmarshalJSON` are a model struct's; its inline enum is `<Struct><Field>`, `HealthCheckResponseStatus`, with its `const` block | H health.go:43-64@8dd4897 |
| The name follows the Go method name, as the params type does: `create` gives `BetaSkillNewResponse`, `retrieve` gives `BetaSkillGetResponse` | A betaskill.go:48, 60, 117, 166@80df704 |
| The method structs follow the methods in method order, before the params types | A betaskillversion.go:131-305@80df704 |
| On v1 the same name form: `AgencyGetResponse`, `CardProvisionResponse` | O agency.go:38, 49@f279718; L card.go:944@008aeaf |
| On v1, in a file with declared models, the method structs follow the models and precede the params types | L card.go:375-943 (models), 944-1180 (method structs `CardProvisionResponse`, `CardWebProvisionResponse`), 1181 (params, `CardNewParams`)@008aeaf |

#### camelCase wire names

| Shape | Citation |
|---|---|
| A camelCase path parameter's local name splits at its hump, so the initialism applies: `volumeId` is `volumeID` | H instancevolume.go:38@8dd4897 |
| The same for exported field names: `agencyId` is `AgencyID`, `fareUrl` is `FareURL`, `privateService` is `PrivateService` | O agencieswithcoverage.go:92, agency.go:101, 104@f279718 |
| The error for an empty path argument keeps the wire name: `missing required volumeId parameter` | H instancevolume.go:45@8dd4897 |

### What is written, and its basis
- **v2 method response structs**, as the rows above show, for a JSON response decoded from the whole body (no
  envelope) of a method that is not paged, when the object is plain (not a map, not nullable, nothing composed) and
  every field is one v2 writes. The struct is the inline-object rule of [part 12](go-output-observed-v1-12.md) under
  the name `<Prefix><Method>Response`.
- **camelCase wire names**: `GoNamingService` splits a name where a lower-case letter or digit meets a capital before
  the shared namer cases it, each word keeping its own casing, so the Go initialisms apply and a capital run stays one
  word (`ETag`, `URLPath`). Enum constant names keep their own rule. TypeScript and Python names do not move: the
  shared namer is unchanged.
- **UNCONFIRMED** (*dated 2026-12-05*):
  - On v2, where the method structs sit in a file that also declares models: after the models, as L shows on v1; no
    v2 file shows both.
  - A method struct carries no doc comment: neither H's `Health` schema nor A's skill schemas have a description, so
    no pin shows one with a description.
  - The seven responses A names after a model (`DeletedFile`, `FileMetadata`, `MessageTokensCount`,
    `DeletedMessageBatch` and their beta forms, A betafile.go:74, 106, 122@80df704) are written as method structs
    (`BetaFileDeleteResponse` and so on). Their spec schemas are `$ref`s no model of the derived compile config
    declares, exactly as the skill schemas are; A's own config declares models for them. Nothing in the spec tells the
    two apart, so the one rule applies, and the derived config's missing models show as a naming difference.
  - A camelCase config key (`apiKey`) now gives `WithAPIKey`, as the split runs on every exported name, client
    options included. A has `WithAPIKey` (A option/requestoption.go:272@80df704), but its setting is the snake_case
    `api_key`, so the camelCase case is unpinned (task 636 B3 review).
  - A method answering with an inline `object` schema (no `$ref`) is written as the method struct by the same rule.
    Every pin above is a `$ref` to a schema no model declares; the inline case is a composition (task 636 B3 review).

### What stays refused (F23 (M5))
- On v2, a method response whose object is nullable, composed (`allOf`), or has a field v2 does not write.
- On v1, every method response no model declares (*dated 2026-12-05: written since task 636 B3-v1, plain or
  embedding one `allOf` model, [part 15](go-output-observed-v1-15.md)*). OneBusAway's 28 are `allOf` compositions of the `$shared`
  `ResponseWrapper` with an inline `data` object holding `$shared` `References` (onebusaway-c42d3d0a-openapi.yml:47-55).
  O writes them as `<Service><Method>Response` embedding `shared.ResponseWrapper` last, outside the `JSON` metadata
  struct, with nested inline structs (`AgencyGetResponseData`, `AgencyGetResponseDataEntry`, O agency.go:49-131@f279718).
  That needs the v1 `shared` package (refused, [part 4](go-output-observed-v1-4.md); *dated 2026-12-05: written since task
  636 B3-v1, [part 15](go-output-observed-v1-15.md)*), v1 inline objects (refused,
  [part 12](go-output-observed-v1-12.md)) and `allOf` embedding, none written yet. L's plain v1 method struct
  (`CardProvisionResponse`) is pinned but not written alone, as no Go fixture needs it without the rest.

<!-- source: 03-stainless-reference/go-output-observed-v1-15.md -->

## Go output observed (v1, part 15): OneBusAway's v1 responses

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[14](go-output-observed-v1-14.md). The keys O (OneBusAway go-sdk), L (lithic-go), K (knock-go), the citation form and
the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the repositories was executed. The
sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 636 B3-v1 (M7 fix round 1) writes, on the v1 surface, what OneBusAway's 28 responses need, in three steps: the
v1 `shared` package, v1 inline objects, and a method response that composes a declared model by `allOf`.

### 1. The v1 `shared` package

#### What the pins show

| Shape | Citation |
|---|---|
| The config's `$shared` models (`references`, `response_wrapper`) are written in `shared/shared.go`, package `shared`, whose only import is `internal/apijson` | O shared/shared.go:3-7@f279718 |
| Each is a v1 response struct: fields, the `xxxJSON` metadata struct, `UnmarshalJSON` and `RawJSON`, as in a resource file; the models follow in name order (`References`, then `ResponseWrapper`) | O shared/shared.go:9-36, 513-537@f279718 |
| No param embed aliases (`paramObj`, `paramUnion`): those are v2's | O shared/shared.go@f279718 |
| `aliases.go` declares `type Error = apierror.Error`, then one alias per exported type of the file, in file order, each under "This is an alias to an internal type." | O aliases.go:10-61@f279718 |
| A root file names a shared model `shared.<Name>`, and imports the package: `res *shared.ResponseWrapper` | O reportproblemwithstop.go:17, 40@f279718 |
| L's shared package also holds string enums, whose constants are aliased under "This is an alias to an internal value.", and params forms (`AddressParam`) | L shared/shared.go:13, 69@008aeaf; L aliases.go:12-27@008aeaf |

#### What is written, and its basis
- On v1, a `$shared` model that is an object used only in responses is written in `shared/shared.go` by the v1
  resource file writer, in name order (the v2 rule, [part 7](go-output-observed-v1-7.md)), with `apijson` the only
  import, and aliased in `aliases.go` by the v2 alias rule. A root file's reference is `shared.<Name>`, and the file
  imports `shared` when it holds one (the v2 rule, now shared by both surfaces).
- **Refused on v1** (*dated 2026-12-05*): any other `$shared` model (an enum, a union, a model with a params form):
  L shows them, but their alias forms and the params forms' qualification are not written yet; and, as on v2, a
  shared model that uses a model of a resource.

### 2. v1 inline objects

#### What the pins show

| Shape | Citation |
|---|---|
| A response property holding a schema no model declares (`$ref`'d or inline) is the struct `<Owner><Property>`, a full v1 response struct with its metadata and methods: `Entry AgencyGetResponseDataEntry` | O agency.go:72, 94-131@f279718 |
| The struct's doc comment is the object's description; the field's, the property's | O arrivalanddeparture.go:185-186, 239-240@f279718 |
| A nullable one is the same struct, its field tagged `api:"nullable"` | O arrivalanddeparture.go:280-281, 346@f279718 |
| A list of them is `[]<Owner><Singular>`, the item named after the property's singular: `Situations []ReferencesSituation`, `NearbyStopIDs []…DataEntryNearbyStopID` | O shared/shared.go:12, 116@f279718; O arrivalsanddeparturesforlocation.go:95@f279718 |
| The item's own inline types are named under the plural: `ReferencesSituationsActiveWindow`, `ReferencesSituationsConsequencesConditionDetailsDiversionPath`; its inline enums too, `DocumentRequiredDocumentUploadsStatus` | O shared/shared.go:121, 229, 273@f279718; L shared/shared.go:175, 244@008aeaf |
| The nested types follow their owner's methods, depth first, in field order | O shared/shared.go:116-402@f279718; O arrivalanddeparture.go:87-398@f279718 |
| In `aliases.go`, a shared enum's constant is aliased under "This is an alias to an internal value." | L aliases.go:17-21@008aeaf |

#### What is written, and its basis
- On v1, a response property holding a plain inline object (properties, no additional properties, nothing composed),
  nullable or not, or a list of non-nullable ones, is written as the rows above show (`V1InlineObjectService`), when
  every response field of the object is one v1 writes. The rule applies in a resource file and in `shared/shared.go`,
  and the shared constants' aliases take L's comment.
- **UNCONFIRMED** (*dated 2026-12-05*): an inline object holding an inline enum outside a list item (a composition of
  O's object rule and the enum rule), and an inline object in a declared model of a resource file (O's are in
  `shared/shared.go` and in method responses). *Update 2026-12-05 (round 3):* the second is pinned, see
  [part 16](go-output-observed-v1-16.md) section 3, and no longer UNCONFIRMED.
- **Refused** (*dated 2026-12-05*): an inline object holding a union (no pin; its registration would be missed), a
  list of nullable inline objects, an inline object in params (L writes `param.Field[…]` structs, not written yet),
  and a map.
- **Not written, a naming gap:** O and L write a plural initialism whole, `RouteIDs`, `StopIDs`, `PlayerIDs`
  (O shared/shared.go:409@f279718; K and L, `player_ids`, `network_claim_ids`). The Go namer did not, so `routeIds`
  was `RouteIds`; it is a naming rule of its own (a bare `ids` query field is already written `Ids`). *Update
  2026-12-05 (round 3):* written now, see [part 16](go-output-observed-v1-16.md) section 1.

### 3. A method response composed by `allOf`

#### What the pins show

| Shape | Citation |
|---|---|
| A response that is an `allOf` of the `$shared` `ResponseWrapper` and an inline object (onebusaway-c42d3d0a-openapi.yml:47-56) is the method's own struct `<Service><Method>Response`, the method returning `res *AgencyGetResponse` | O agency.go:38, 49@f279718 |
| Its fields are the inline object's own (`Data`), then `JSON xxxJSON`, then the composed model embedded, `shared.ResponseWrapper`, last | O agency.go:49-53@f279718 |
| Its metadata struct lists only its own fields (`Data`), not the embedded model's | O agency.go:55-61@f279718 |
| Its inline objects follow it, depth first (`AgencyGetResponseData`, `AgencyGetResponseDataEntry`) | O agency.go:71-131@f279718 |
| The method structs follow the methods in method order, after the models, before the params | O arrivalanddeparture.go:65, 399, 756@f279718; L card.go:375-943 (models), 944-1180 (method structs `CardProvisionResponse`, `CardWebProvisionResponse`), 1181 (params, `CardNewParams`)@008aeaf |
| With nothing composed, a plain method struct: `CardProvisionResponse` | L card.go:944-949@008aeaf |

#### What is written, and its basis
- On v1, a JSON response decoded from the whole body (no envelope) of a method that is not paged, whose object no
  model declares, is the method's own struct (`V1InlineObjectService.toMethodResponse`), named by part 14's rule:
  its own properties as fields, each written as a v1 response field (inline objects by step 2), then `JSON`, then,
  when the `allOf` composes one declared object model v1 writes as a response struct, that model embedded, as
  `shared.<Name>` when shared. The struct, its metadata (own fields only) and its inline objects are written as the
  rows above show, after the file's models and before its params.
- **UNCONFIRMED** (*dated 2026-12-05*): a composed model of a resource (O's is shared; the same embedding, unqualified);
  a method struct's doc comment, taken from the object's description (none of O's has one); the inline-object case
  of part 14's `findMethodResponseObject` applies here too.
- **Refused** (*dated 2026-12-05*): two or more composed models, a composed model that is not a non-nullable object
  model v1 writes (an enum, a union, a request-only model), a nullable or merged object, an object with no own
  property, and an own field v1 does not write (a constant, a union in an inline object). v2 keeps refusing every
  composed response (part 14).

### OneBusAway after B3-v1
- Every `Unsupported/NotYetWritten` refusal is gone (36 before this round, 0 after). Its build still refuses on GO1, a
  `Config/KeyNotApplicable` Error (its README `pagination` slot names an endpoint that is not paginated), so it reaches
  no parity check yet; GO1 is outside this round.

### Related
- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [14](go-output-observed-v1-14.md).

<!-- source: 03-stainless-reference/go-output-observed-v1-16.md -->

## Go output observed (v1, part 16): plural id words, method order, inline objects of a declared model

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[15](go-output-observed-v1-15.md). The keys O (OneBusAway go-sdk), L (lithic-go), K (knock-go), H (hypeman-go), A
(anthropic-sdk-go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`).

Task 638 (M7 parity round 3, Go) settles three things the earlier rounds left open.

### 1. Plural id words

| Shape | Citation |
|---|---|
| A plural `ids` word after another word is written whole: `routeIds` is `RouteIDs`, `staticRouteIds` is `StaticRouteIDs`, `stopIds` is `StopIDs` | O shared/shared.go:409-410@f279718; O scheduleforroute.go:125@f279718 |
| In the middle of a name too: the resource `route_ids_for_agency` is `RouteIDsForAgencyService`, `NewRouteIDsForAgencyService`, in `routeidsforagency.go`; a client field `RouteIDsForAgency` | O routeidsforagency.go:18-31@f279718; O client.go:33, 94@f279718 |
| The same for a snake_case name: `player_ids` is `PlayerIDs`, `network_claim_ids` is `NetworkClaimIDs` | K recipientchanneldata.go:74@4b86a0d; L dispute.go:229@008aeaf |
| The list item of such a property is singular, `NearbyStopID` | O arrivalsanddeparturesforlocation.go:95@f279718 |

- **Written:** an exported name or a resource's type prefix in which a word `ids` has a word before it
  (`GoNamingService`), at the end or inside the name.
- **Not changed:** a bare `ids`. No pinned Go SDK writes one as a Go identifier, so it keeps the existing `Ids` of
  stainlex's query snapshot (part 1's closed initialism list is for words, not their plurals). A leading `ids`
  (`ids_filter`) and a local name (`routeIds` as an argument) are UNCONFIRMED and stay as written.

### 2. The order of a resource's methods

| Shape | Citation |
|---|---|
| Config `list`, `retrieve`: the file declares `Get`, then `List` | O arrivalanddeparture.go:42, 54@f279718, config test/fixtures/config/real/OneBusAway-sdk-config/stainless.yml:97-102 |
| Config `list create get update delete standby restore fork start stop logs stat stats wait`: the file declares `New Update List Delete`, then `Fork Get LogsStreaming Restore Standby Start Stat Stats Stop Wait` | H instance.go@8dd4897, config test/fixtures/config/real/kernel-hypeman-9f6b1712/stainless.yml:87-101 |
| `New Get Update List Delete`, then `ConvertPhysical Embed GetEmbedHTML GetEmbedURL Provision Reissue Renew GetSignals GetSpendLimits SearchByPan WebProvision`; the config names `retrieve_signals`, `retrieve_spend_limits` are the Python SDK's | L card.go:53-363@008aeaf; lithic-python-0.130.0 api.md:307-317 |
| `New Get List Delete`, then `Cancel ResultsStreaming` | A messagebatch.go@80df704 |
| `List Delete`, then `AddSubscriptions DeleteSubscriptions Get GetChannelData GetPreferences ListMessages … Set …`: a method named `get` sits among the others | K object.go@4b86a0d |

- **Rule, settled by the five SDKs:** `create`, `retrieve`, `update`, `list`, `delete` first, in that order, those the
  resource has; then every other method by its config name, alphabetically (a method named `get` is one of them: H
  and K). A paged method's `ListAutoPaging` and a streaming method's variant follow their base method.
- stainlex wrote config order until this round. It applies the rule in `listWrittenMethods`, so the service, the
  params and the response structs, the constants and the conformance driver all follow it.
- UNCONFIRMED: the rule for a config that names two standard methods alike, and for a method name that sorts by
  case; no pin shows either.

### 3. Inline objects of a declared model, in a resource file

L's `CardSpendLimits`, a declared model of `cards` that `GetSpendLimits` returns (L card.go:334, 402-426@008aeaf, listed
as a type in lithic-python-0.130.0 api.md:295), has its object properties as `CardSpendLimitsAvailableSpendLimit`,
`CardSpendLimitsSpendLimit` and `CardSpendLimitsSpendVelocity`, each written as a model struct right after it
(L card.go:426, 457, 485@008aeaf). The name is part 15's `<Owner><Property>`. L's OpenAPI document is not in the
cache, so the properties being inline is read from that name, which a `$ref`ed schema would not have. The rule
therefore holds in a resource file as it does in `shared/shared.go` (part 15 section 2), and part 15's UNCONFIRMED label
for it is dropped.

### Related
- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [15](go-output-observed-v1-15.md).

<!-- source: 03-stainless-reference/go-output-observed-v1-17.md -->

## Go output observed (v1, part 17): body objects, maps and lists of them, a raw body beside query params, leading method words

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[16](go-output-observed-v1-16.md). The keys H (hypeman-go), A (anthropic-sdk-go) and L (lithic-go), the citation form
and the provenance rule of part 1 apply. Everything is paraphrased, and nothing from the repositories was executed. The
sources were read in stainlex's pinned reference cache (`test/reference/.cache`).

Task 639 (M7 parity round 4, Go) writes the shapes below, all on the v2 surface unless a row says otherwise.

### 1. An enum inside a body object

| Shape | Citation |
|---|---|
| An optional string enum inside a params inline object is a plain `string`, `json:"x,omitzero"`, documented with its description, a blank line and "Any of …" | H instance.go:1627-1632@8dd4897 (`Mode`, three objects deep); A messagebatch.go:670-678@80df704 (`ServiceTier`, two deep) |
| Its values are registered in an `init()` right after the struct's two methods: one `apijson.RegisterFieldValidator` call, with the struct as its type argument, whose arguments are the wire name and the values on one line | H instance.go:1644-1648@8dd4897; A messagebatch.go:801-805@80df704 |
| Two such fields share one `init()`, one call each, in the spec's property order (not the struct's field order) | A betamessagebatch.go:844-851@80df704 (`service_tier` before `speed`; the struct declares `Speed` first) |
| An enum directly in the method's params struct keeps its own type, `<Params><Field>` | H instance.go:1460, 1571-1578@8dd4897 (`InstanceNewParamsHypervisor`) |

Written: an optional, non-nullable string enum in any params inline object (`ParamInlineObjectService`). Refused: a
required one (no pin shows one). Not changed: enums inside a declared model's params form, which follow the params-form
scope rule.

### 2. Lists and maps of inline objects in a JSON body

| Shape | Citation |
|---|---|
| A list of inline objects is `[]<Owner><Singular>`; the item's struct does not take the field's description, which stays on the field | A messagebatch.go:491-493, 505-506@80df704 (`Requests []MessageBatchNewParamsRequest`); H instance.go:1487@8dd4897 (`Inject`) |
| A map of inline objects is `map[string]<Owner><Singular>`, the same way | H instance.go:1440-1444, 1485-1486@8dd4897 (`Credentials map[string]InstanceNewParamsCredential`, H's one map of objects) |
| The item's or value's own inline types are named under the singular, unlike v1's response list items (part 15), which use the plural | A messagebatch.go:534@80df704 (`MessageBatchNewParamsRequestParams`); H instance.go:1504-1548@8dd4897 (`InstanceNewParamsCredentialInjectAs`, `…CredentialSource`) |
| A required inline object or list keeps `omitzero` beside `api:"required"` | H instance.go:1487-1488@8dd4897; A messagebatch.go:516@80df704 |

UNCONFIRMED: a list item or map value whose own schema has a description (neither pin's has one); stainlex leaves the
struct undocumented beyond its required-fields line. Refused: a list or map of nullable objects.

### 3. A raw body beside query params

| Shape | Citation |
|---|---|
| The method takes `body io.Reader` then `params <Method>Params`, and sends `params` to `requestconfig` after prepending `option.WithRequestBody(<media type>, body)` | H volume.go:76-82@8dd4897 |
| The params struct holds the query fields and declares `MarshalMultipart()` (the multipart body the option overrides), a blank line, then the documented `URLQuery()` | H volume.go:185-222@8dd4897 |

Written: a required binary or `text/*` body whose method's other parameters are path or query parameters. Refused, as
before: a raw body beside header or body fields.

### 4. Leading `create` and `retrieve` words

| Shape | Citation |
|---|---|
| `create_from_archive` is `NewFromArchive`, and its params `VolumeNewFromArchiveParams` | H volume.go:76, 185@8dd4897 |
| `retrieve_signals` is `GetSignals`; `retrieve_spend_limits` `GetSpendLimits` | L account.go:98@008aeaf (config names from lithic-python api.md:42-43) |
| `retrieve_metadata` is `GetMetadata`, its params `BetaFileGetMetadataParams` | A betafile.go:106, 241@80df704 |

No pin writes a `Create…` or `Retrieve…` method, so the whole-name renames of part 1 (`create` is `New`, `retrieve` is
`Get`) now apply to the leading word of any method name.

### 5. Headers the client sends itself

| Shape | Citation |
|---|---|
| A's spec declares `anthropic-version` and `x-api-key` as header parameters of its operations | anthropic-04225437-openapi.yml:2358, 2469 |
| No A params struct holds either; a method's params hold only its own header, `Betas` | A betafile.go:205-219@80df704 (`BetaFileListParams`) |
| A sends the version from its runtime and the key through the client option | A internal/requestconfig/requestconfig.go:168@80df704; A option/requestoption.go:272-276@80df704 |

Written (task 639): a header parameter the SDK model marks client-managed (a `client_settings.default_headers` key, a
client option's `send_in_header`, or the client's auth header) is no params field and no method parameter on v2, the
same rule the TypeScript and Python writers follow. The default header itself stays a client behaviour warning on Go,
as before. v1 keeps refusing header parameters.

### 6. Hypeman-go's check 1 when it first built (counts corrected)

When hypeman-go first built (task 639 B5), its check 1 had 20 rows: 10 for `lib/cp_test.go` (9 symbols plus one
"too many errors" line) and 10 writer rows (build 2, client 1, instance 2, schedule 2, resource 3). The B5 report
first gave 11 and 9; the totals were right. The writer rows and the `lib/` rows are taken up in
[part 18](go-output-observed-v1-18.md).

<!-- source: 03-stainless-reference/go-output-observed-v1-18.md -->

## Go output observed (v1, part 18): whole bodies, `CPUs` and `MB`, streams with no block, the custom code, the runtime's `any`

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[17](go-output-observed-v1-17.md). The keys H (hypeman-go), A (anthropic-sdk-go), L (lithic-go), O (OneBusAway go-sdk)
and K (knock-go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`). Task 639's Go part 4b (M7 parity round 4) writes the shapes below, on the v2 surface.

### 1. A JSON body that is a declared model, held whole

| Shape | Citation |
|---|---|
| The body of `instances.standby` is a `$ref` to `StandbyInstanceRequest`, which the config declares as a model | hypeman openapi.yaml `/instances/{id}/standby`; stainless.yaml:85@ebac695 |
| The params struct holds one field, named for the model, typed as its params form, with no tag and no comment | H instance.go:1781-1784@8dd4897 (`StandbyInstanceRequest StandbyInstanceRequestParam`) |
| `MarshalJSON` marshals that field as the body itself; `UnmarshalJSON` is the usual one | H instance.go:1786-1791@8dd4897 (`shimjson.Marshal(r.StandbyInstanceRequest)`) |
| `internal/encoding/json` is imported as `shimjson` | H instance.go:17@8dd4897 |
| The model is written in its params form only: no response struct `StandbyInstanceRequest` | H instance.go:1281-1298@8dd4897 |
| The same for `SetSnapshotScheduleRequest` and `MemoryReclaimRequest` | H instancesnapshotschedule.go:83-93; resource.go:380-390@8dd4897; stainless.yaml:88, 185@ebac695 |
| A body that is a `$ref` to a schema the config does not declare is flattened into fields | H `InstanceNewParams` for `CreateInstanceRequest`, and the other ten such bodies |

Exactly H's three bodies that are a `$ref` to a declared model are held whole, and none of its others. A declares no
body's schema as a model, so it has no counter-example. Written (task 639) on v2 for a JSON body. The SDK model records
the model as `IMethodModel.bodyModelName` and still flattens the body for every writer, so no other target changes.
The Go writer counts the model as request-used. **UNCONFIRMED:** a whole body beside query or header fields (no pin),
v1 (no pin), and a model that a response also uses (it would get both forms).

### 2. `CPUs` and `MB`

| Shape | Citation |
|---|---|
| `cpus` is `CPUs` | H build.go:253@8dd4897 |
| `memory_mb` is `MemoryMB`; `framebuffer_mb` is `FramebufferMB` | H build.go:267; resource.go:89@8dd4897 |
| `vcpus` stays one word, `Vcpus`; `allocated_vcpus` is `AllocatedVcpus` | H instance.go:715, 903@8dd4897 |

A, L and O name no `cpus` or `mb` word. `mb` joins the closed initialism list. `cpus` is a word override, as `pdfs` and
`webp` are for enum values (part 1, "Naming"). It is not a plural-initialism rule: a bare `ids` still has no pin.
Both are written on v1 too, UNCONFIRMED there, as the other v2-only words of the list are.

### 3. A `text/event-stream` response with no `streaming` block

| Shape | Citation |
|---|---|
| `instances.logs` and `builds.events` have no `streaming` block, and their spec responses are `text/event-stream` | stainless.yaml:106, 204@ebac695; hypeman openapi.yaml `/instances/{id}/logs`, `/builds/{id}/events` |
| Go writes each as a method that always streams, `LogsStreaming` (`Stream[string]`) and `EventsStreaming` (`Stream[BuildEvent]`), with no plain twin | H instance.go:129-143; build.go:83-97@8dd4897 |
| The TypeScript SDK streams both too | hypeman-ts src/resources/instances/instances.ts:128-136; builds.ts:50-58@22f83f9 |

This contradicts MB-2, which reads such a response as binary. MB-2 is unchanged here. The SDK model now also records the
stream beside the binary response (`IMethodModel.unconfiguredEventStream`), only when its event is a declared model or
a plain `string`, and only the Go writer reads it. A plain `string` event is written as `Stream[string]`. Whether the
other targets should follow hypeman-ts is a question for MB-2, not answered here.

*2026-12-06 (H5).* The TypeScript writer now reads it too and follows hypeman-ts: the method always streams, and a
plain `string` event is declared under the inferred response name, `InstanceLogsResponse = string`, which `api.md`
lists (hypeman-ts `src/resources/instances/instances.ts:128-139,790`, `api.md:48,58@22f83f9d`). The SDK model claims
that name in `IMethodStreamingModel.eventTypeName`; Go does not read it, so Go's `Stream[string]` is unchanged. Python
still writes the binary response.

### 4. The custom code in `lib/`

H's `lib/` is hand-written (part 1, "Generator-immune directories"). The Go parity route now lays the baseline's
`lib/` over the new SDK before the checks, as the TypeScript route lays its custom code (P5; `customCodeDirectories`).
Its tests and its surface then match. The laid `lib/` imports modules that the new SDK's `go.mod` does not require
(go-containerregistry, gorilla/websocket; H go.mod@8dd4897 requires them and `replace`s docker/cli). Go resolves them,
and the modules they need in turn, at the versions their own `go.mod` files ask for. Two of those transitive versions
are not in the seeded module cache: docker/cli v29.0.3 (H `replace`s it with v29.2.0, go.mod:59) and otel v1.36.0 (H
pins v1.38.0). So check 1 reports one row, "the baseline check". How a Go adoption carries the custom code's `go.mod`
requirements is answered in [part 20](go-output-observed-v1-20.md), section 1.

### 5. The runtime's empty interface

| Runtime | Spelling | Citation |
|---|---|---|
| v1: O, L, K | `interface{}` in the client's request methods and `option.WithJSONSet` | O client.go:153, option/requestoption.go:171@f279718 (`go 1.22`); L client.go:171, option/requestoption.go:171@008aeaf (`go 1.22`); K client.go:111, option/requestoption.go:170@4b86a0d (`go 1.21`) |
| v2: H, A | `any` | H client.go:113, option/requestoption.go:171@8dd4897 (`go 1.24.0`); A client.go:101, option/requestoption.go:171@80df704 (`go 1.23.0`) |

The split follows the runtime generation, not the release date: O (2026-08-23) is later than H (2026-07-28).
stainlex's common runtime keeps `any` on both surfaces, the same type. So OneBusAway's seven check-2 rows are a measured
runtime difference, owned by phase 3.

<!-- source: 03-stainless-reference/go-output-observed-v1-19.md -->

## Go output observed (v1, part 19): the README sections and the `api.md` form

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[17](go-output-observed-v1-17.md). The keys H (hypeman-go), K (knock-go), O (OneBusAway), L (lithic-go) and A
(anthropic-sdk-go), the citation form and the provenance rule of part 1 apply. Everything is paraphrased, and nothing
from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`).

Task 467 (M5b) writes the shapes below. The part number 19 leaves 18 to the naming and params lane.

### 1. README sections

K and O are the v1 template and H the v2 one. A's README is customised (78 lines) and is not a template.

| Shape | Citation |
|---|---|
| Order: title, Installation, Requirements, Usage, Request fields, Response objects, RequestOptions, Pagination, Errors, Timeouts, File uploads, Retries, raw response data, custom requests, Middleware, Semantic versioning, Contributing | K README.md:1-399@4b86a0d; O README.md:1-355@f279718 |
| v2 adds `### Request unions` after Request fields and `### Response Unions` after Response objects | H README.md:128,219@8dd4897 (absent in K and O) |
| Pagination, File uploads and the custom-requests sections are written even by an SDK with no paged list or upload, with their prose and no example | O README.md:158-165, 209-220@f279718 |
| The text of Request fields, Response objects, File uploads and the undocumented-params block differs by surface (`param.Field[T]` and `F(...)` against `param.Opt[T]` and struct literals; `FileParam` against `File`; `interface{}` against `any`) | K README.md:74-143, 245-256, 328-341@4b86a0d; H README.md:70-257, 334-363, 427-440@8dd4897 |
| The other sections read alike in K and H | K README.md:168-243, 258-300, 351-397@4b86a0d; H README.md:283-332, 365-400, 450-485@8dd4897 |
| The README names the module and the package: `// imported as <package>`, `*<package>.Error`, the pkg.go.dev badge and options link | K README.md:3,16,205@4b86a0d; O README.md:3,16,170@f279718 |
| The Go floor reads `This library requires Go 1.22+.` in H and O, and `1.18+` in K, whose `go.mod` says 1.21 | H README.md:40@8dd4897; O README.md:34@f279718; K README.md:34@4b86a0d |
| The feedback link is `https://www.<module path>/issues`, for a module on github.com | K README.md:396@4b86a0d |
| Sections that call one of the SDK's own methods pick it by a rule no pin states: K uses `Users.Get`, O `CurrentTime.Get`, H `Health.Check` | K README.md:56,212,237@4b86a0d; O README.md:55,177,202@f279718; H README.md:61,271@8dd4897 |

Written: every row above, with `{package}`, the module path and the `go` directive substituted
(`GoReadmeService`, over `goSharedReadmeText`, `goV1ReadmeText` and `goV2ReadmeText`).

Not written, and so UNCONFIRMED:
- **A code block that calls a method of the SDK**, and the Usage program: the method and its params literal come from
  the rule in the last row. The prose is reworded where it pointed at the block (no trailing colon, no "for example"). One `Unsupported/ReadmeBlockOmitted` Note names the sections: Usage, RequestOptions, Pagination, Errors, Timeouts, Retries and Accessing raw response data (K README.md:36,145,168,202,226,258,280@4b86a0d).
- **The `go get -u '<module>@v<version>'` pin**: the SDK model has no version (K README.md:25-29@4b86a0d).
- **The Contributing section**: it links a `CONTRIBUTING.md` this target does not write yet (K README.md:399-401@4b86a0d).
- **H's Development section** and the `option.WithDebugLog` sentence: K and O lack both, so whether either is v2 or
  H-only is not shown (H README.md:279, 498-515@8dd4897).
- **H's `:mango:` line**, which is H's own.
- **The README's Go floor when `go_language_version` is set**: no pin sets it.

### 2. `api.md`

| Shape | Citation |
|---|---|
| No `# <Client>` title: the file starts at its first group | K api.md:1@4b86a0d; H api.md:1@8dd4897; O api.md:1@f279718; A api.md:1@80df704 |
| A group is `# <Resource>`, then `Params Types:`, `Response Types:` and `Methods:`, each present only when it has entries; a sub-resource is one heading deeper | K api.md:12-28@4b86a0d (`# Recipients` at 12, `Params Types:` 14, `Response Types:` 19, `## Subscriptions` 24 with `Response Types:` alone at 26); H api.md:9-17,85-90@8dd4897 (`# Health` with `Response Types:` and `Methods:`; `## AutoStandby` with `Methods:` alone at 87) |
| A type is `<package>.<Name>`, the package and the name each a pkg.go.dev link | K api.md:5@4b86a0d |
| An object model is listed as `<Name>` under Response Types and `<Name>Param` under Params Types; a union model as `<Name>Union` and, on v1, `<Name>UnionParam` | K api.md:5,21@4b86a0d (`ConditionParam`; `Recipient`); K api.md:16-17,22@4b86a0d (`RecipientReferenceUnionParam`, `RecipientRequestUnionParam`; `RecipientReferenceUnion`) |
| An enum model used on both sides is listed on both | L api.md Cards: `SpendLimitDuration` under both lists@008aeaf |
| The lists follow model order, then each method's own response struct | L api.md Cards: `CardProvisionResponse` and `CardWebProvisionResponse` last@008aeaf |
| A method is `client.<Resource>.<Method>(ctx context.Context, <path args> string, <params>) (*<Result>, error)`, titled by the verb and path, the method linking to `<Service>.<Method>` | H api.md:17@8dd4897; O api.md:24@f279718 |
| The params argument is `body` for a body and `query` for a query on K and O; A names a query-only GET's `params`, and H a raw body's companion `params` | K api.md:79-80@4b86a0d; A api.md:240@80df704; H api.md:144@8dd4897 |
| A method with no result is a bare `error`, with no parentheses | H api.md:29@8dd4897 |
| A list result is `\*[]<package>.<Name>`; a page is `\*pagination.<Page>[<package>.<Item>]`, the page in `packages/pagination` | H api.md:28@8dd4897; L api.md:40@008aeaf |
| A raw response is `\*http.Response`, unlinked; a raw body is `body io.Reader`, linked to the builtin page's `io.Reader` anchor | A api.md:532@80df704; H api.md:144@8dd4897 |
| `<Method>Streaming` has no entry | A api.md: no `Streaming`@80df704 |

Written: the rows above (`GoApiMdService`). Every name comes from the writer's own naming and result services, so
an entry names what the SDK declares.

Not written, and so UNCONFIRMED:
- **The `$shared` group**: its form differs by pin, `# Shared` with both labels in K, `# Shared Response Types` in O,
  and `# Shared Params Types` beside `# Shared Response Types` in H and A.
- **A stream-only method's entry**: it is written as its `<Method>Streaming` twin alone, which no pin lists.
- **K's value result** (`(knock.User, error)`): K's vintage returns a value, the writer's v1 returns a pointer as O does.

<!-- source: 03-stainless-reference/go-output-observed-v1-2.md -->

## Go output observed (v1, continued)

This page continues [Go output observed (v1)](go-output-observed-v1.md). That page holds the sources (keys A, H, K and
O), the citation form, the provenance rule and the main UNCONFIRMED list, and the same conventions apply here. This
page records which reference files the Go walking skeleton ships (M4 task 326), and on what evidence. M5b's evidence
tasks clear or replace each UNCONFIRMED entry ([ON-25](../06-decisions/overnight-decisions-2026-11-10.md)).

### Update, 2026-11-12: the skeleton's runtime and its evidence

**Method.**
- Each file under `packages/targets/go/runtime/` is H's file at `8dd4897` with two placeholders put in: H's module
  path and the root package name.
- For each file, the module path and package name were normalised, then H was diffed against A at `80df704`. The
  counts below are changed lines.
- A file is admitted in one of two ways:
  - **by banner**, when it opens with the generated-file line;
  - **by identity**, when it is a fixed runtime file identical in H and A.
- The rest are admitted by neither, and stay **UNCONFIRMED**. A bannered file proves its own generated shape, but a
  line H has and A lacks has no recorded bot-codegen commit (no `git log -S` was run; the caches hold no `.git`). Each
  such line is UNCONFIRMED too.

**Admitted by identity (0 lines differ between H and A).**
- `field.go`
- `internal/apiform/{form,richparam,tag}.go`
- `internal/apijson/{enum,field,port,subfield,tag,union}.go`
- `internal/apiquery/{query,richparam,tag}.go`
- `internal/encoding/json/{decode,fold,scanner,tables,tags}.go`, `sentinel/null.go`, `shims/shims.go`
- `packages/param/{null,option,param}.go`
- `packages/respjson/respjson.go`

**Admitted by neither: UNCONFIRMED (11 files).** All are H's newer vintage. Each Go Authors header is kept.

| File | H vs A | What differs |
|---|---|---|
| `internal/apiform/encoder.go` | 4 | the `typ` field rename |
| `internal/apijson/encoder.go` | 4 | the `typ` field rename |
| `internal/apijson/decoder.go` | 21 | the `typ` rename; A also has a custom-decoder registry |
| `internal/apijson/registry.go` | 8 | A's `RegisterCustomDecoder` |
| `internal/apiquery/encoder.go` | 4 | the `typ` field rename |
| `internal/encoding/json/encode.go` | 21 | H's `EDIT(begin)` skip-compaction option |
| `internal/encoding/json/indent.go` | 17 | the same option |
| `internal/encoding/json/stream.go` | 53 | H comments out `RawMessage` |
| `internal/encoding/json/time.go` | 2 | the same option |
| `internal/encoding/json/opt.go` | H only | H's `EDIT` addition |
| `packages/param/encoder.go` | 4 | the skip-compaction calls |

**Bannered, with H-only lines that are UNCONFIRMED.**
- `option/middleware.go` (46): H redacts sensitive headers in the debug log, and A does not
  (H:option/middleware.go:11-79@8dd4897).
- `option/requestoption.go` (16): A's lines are A's own auth and timeout options. The skeleton takes H's generic
  functions and writes the environment and option functions itself.
- `internal/requestconfig/requestconfig.go` (6): A adds `anthropic-version`, `AuthToken` and `RequestID`. The skeleton
  takes H's template and fills its option fields.
- `internal/apierror/apierror.go` (9): A adds `RequestID`, an A hand edit (part 1, "Hand edits").

**Bannered, wholly admitted.**
- `client.go`
- `internal/version.go`
- `aliases.go`
- `default_http_client.go` (H:default_http_client.go:1@8dd4897).

The last carries the generated banner in H, and in O at v1.16.0. That corrects the earlier reading of it as
bannerless ([F23](../02-spec/f23-go.md), item 4). `WithHTTPClient(defaultHTTPClient())` is H's first client default
(H:client.go:35@8dd4897). A's older `client.go` lacks it, which is a vintage difference.

**The vendored licence.** `internal/encoding/json/LICENSE` is Go's own licence text, copied unchanged from the Go
1.27.3 install, because the fork's files point at a `LICENSE` that H does not ship. This settles part 1's
UNCONFIRMED item 12 for the skeleton only. Whether Stainless ships the text is still unobserved.

**Count correction.** ON-25 says the skeleton ships ten UNCONFIRMED runtime files. By this table there are eleven.
The decision's wording is unchanged.

<!-- source: 03-stainless-reference/go-output-observed-v1-20.md -->

## Go output observed (v1, part 20): the custom code's `go.mod` lines, `EscapeSJSONKey`, and hypeman's open rows

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[19](go-output-observed-v1-19.md). The keys H (hypeman-go), A (anthropic-sdk-go), P (openai-go), L (lithic-go),
O (OneBusAway go-sdk) and K (knock-go), the citation form and the provenance rule of part 1 apply. Everything is
paraphrased, and nothing from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`). Task 639's Go part 4c (M7 parity round 4) acts on sections 1 and 2.

### 1. A user's `go.mod` lines survive regeneration

**What the pins show.** Each pin's `go.mod` requires what its generated code needs, plus what its own hand-written
code needs:

| Pin | Beyond `gjson`, `sjson` and `testify`, for example | Code that uses it |
|---|---|---|
| H | go-containerregistry v0.20.7, gorilla/websocket v1.5.3, and `replace` docker/cli v29.0.3 => v29.2.0 (go.mod:6-7, 59@8dd4897) | the hand-written `lib/` (part 18, section 4) |
| A | the AWS SDK modules, oauth2 and the Google API client (go.mod@80df704) | its `bedrock/` and `vertex/` packages |
| P | the Azure and AWS SDK modules (go.mod@e75e3aa) | its `azure/` and `bedrock/` packages |
| L | standard-webhooks (go.mod:6@008aeaf) | the generated `webhook.go` (part 3) |
| K, O | none (go.mod@4b86a0d, @f279718) | none |

No spec names go-containerregistry or a `replace` of docker/cli, so H's lines come from H's maintainers. H is still
regenerated by Stainless, so those lines survive regeneration.

**What the docs say.**
- Stainless commits each new output to `generated` and cherry-picks it onto the integrated branch with git, falling
  back to an AST merge, then to a conflict PR ([raw 03](../99-method/raw/03-platform-and-workflow.md) section 3;
  repo-and-release, "Custom-code merge algorithm"). A human's edit to any file, `go.mod` included, therefore stays
  unless the generated change conflicts with it.
- The Go page says only that a staging repository resolves imports of the production module path with a `replace`
  directive in `go.mod` ([targets/go](targets/go.md)). It does not say that a user's `replace` survives
  regeneration, so it is context here, not support.
- K's CONTRIBUTING lists `lib/` and `examples/` as the directories the generator never touches (part 1,
  "Generator-immune directories"). `go.mod` is not one of them, so the generator writes it and the merge keeps the
  user's lines.

**Reading.** `go.mod` is generated and then merged; it is not generator-owned in the sense of being overwritten. So
carrying a user's `go.mod` lines belongs to the adoption merge, not to the writer. The writer never adds a
dependency the generated code does not use.

**What stainlex does (task 639, round 4c).** The Go parity route lays the baseline's `lib/` over the new SDK (part 18,
section 4), and then carries into the new `go.mod`:
- each baseline `require` line for a module the new `go.mod` does not require;
- each baseline `replace` line for a module the new `go.mod` does not replace.

A module both files require keeps the new `go.mod`'s version, because the generator owns that line. The lines carried
are listed in `custom-code.json` beside the result.

**Measured side effects (task 639 round 4c, fix round 1).** Under `-mod=mod` the carried `go.mod` differs from H's in
two ways that no parity check measures, since no check compares `go.mod`:
- `go mod edit -require` writes no `// indirect` marker, and `-mod=mod` does not restore one. For H, 41 of the 44
  carried requirements were `// indirect` in H's `go.mod` (3 were direct), so 41 markers are dropped. The version Go
  selects is the same either way.
- Go raises the `go` line from the writer's default 1.22 (`defaultGoLanguageVersion`; hypeman's config sets no
  `go_language_version`) to 1.24.0, because the carried modules require it. So hypeman's check 1 compiles the
  generated code at language 1.24, and does not exercise the declared 1.22 floor. H's own `go 1.24.0` may come from
  those same dependencies, so the difference is not counted against the writer.

**UNCONFIRMED.** Which baseline lines a user wrote cannot be told without the generated `go.mod` they were made
against, and no pin holds it. So every line the new `go.mod` lacks is carried. That reading composes the merge rule
(raw 03) with the pins' `go.mod` files above; it is not checked against a real three-way merge.

**Effect on hypeman-go.** With H's `replace` and its indirect pins carried, Go selects docker/cli v29.2.0 and otel
v1.38.0, the versions in H's `go.sum`, which the D106 Go seed already holds. docker/cli v29.0.3 and otel v1.36.0
(part 18, section 4) are no longer needed, so nothing was seeded. `go vet ./...` passes offline with `GOPROXY=off`.
With the `go` line raised as above, hypeman's tests compile at H's own Go version. Check 1 passes. Two baseline tests
fail on both trees on a Windows host, so they are listed as `failingOnBaseline`, not as differences:
`TestSanitizePath`, whose cases expect Unix paths (`/dest/file.txt`, lib/cp_test.go:64-77@8dd4897), and
`TestCpFromInstance_AbsoluteSymlinkTarget`, which needs the symlink privilege. Check 3 then runs, and its one row is
the empty baseline recording that user decision D108 gives to phase 3.

### 2. `EscapeSJSONKey` on v2

A, H and P spell `packages/param.EscapeSJSONKey` on one line, with interpreted string literals:
`strings.NewReplacer("\\", "\\\\", "|", "\\|", …, "?", "\\?").Replace` (A, H and P packages/param/encoder.go:20 at
their pins). H's `internal/apijson/encoder.go:23@8dd4897` spells it the same way. stainlex's v2 runtime wrote the same
replacer over several lines with raw string literals. The value was the same, but check 2 reads the declaration, so
it reported a row. Both v2 files now spell it as the pins do (task 639, round 4c).

### 3. Hypeman's open check-2 rows

The 11 rows left come from the SDK model, and are recorded here with their evidence. None is fixed in round 4c.
They were measured after merging p2-integration `3f9eb705` (2026-12-06): the 13 rows that round 4c measured, less
the two that TypeScript round 4b removes (below).

**`SnapshotSchedule2` and the two signatures that name it (3 rows).**
- The SDK model renamed a declared model whose name is also a resource's class name
  (`ModelDeclarationService.renameClassClashes`, M5c task 494; stainlex-own, UNCONFIRMED, D38). That rule was made for
  TypeScript's namespaces and applies to every target.
- TypeScript round 4b (task 639) keeps the name of a model named like its own top-level resource's class (H-M7 7,
  [TypeScript observed, part 2](typescript-output-observed-2.md)), so `Resources` is written as H writes it
  (resource.go:349@8dd4897), and hypeman-go's `Resources2` and `ResourceService#Get` rows went with that merge.
- A model named like a sub-resource class of its own resource is still renamed, so `instances.snapshot_schedule`'s
  `SnapshotSchedule` stays `SnapshotSchedule2`. H keeps the name, `type SnapshotSchedule struct`
  (instance.go:1184@8dd4897) beside `InstanceSnapshotScheduleService`: a Go service is always `<Name>Service`, so
  the two never clash in Go. hypeman-ts keeps it too (`class SnapshotSchedule`,
  src/resources/instances/snapshot-schedule.ts:10, beside `interface SnapshotSchedule`,
  src/resources/instances/instances.ts:670@22f83f9). TypeScript round 4b kept the rename because its type writers
  cannot yet reach the model through the parent's namespace.
- Keeping the name for Go alone needs the shared SDK model to stop renaming per target, so it waits on the
  TypeScript writer or a ruling. Owner: F23 (M5), parity fix rounds.
- Ruled and fixed in Go 4d (2026-12-06): Go keeps the name, TypeScript keeps its rename
  ([part 23](go-output-observed-v1-23.md), section 1).

**`BuildPolicy` ×4 and `PortMapping` ×4 (8 rows).**
- The config declares `builds.models.build_policy` and `instances.models.port_mapping` (hypeman stainless.yml@ebac695).
  No `$ref` in the spec reaches either schema (`openapi.yml@ebac695` defines `PortMapping` and `BuildPolicy` and
  references neither).
- H writes neither model, nor its enum type: there is no `BuildPolicy` or `PortMapping` anywhere in H's tree. stainlex
  writes both models and their enums (`BuildPolicyNetworkMode`, `PortMappingProtocol`).
- hypeman-ts does write `BuildPolicy` (src/resources/builds.ts:157@22f83f9) and exports `PortMapping` (src/client.ts:102).
- A candidate rule is that Go leaves out a declared model no method reaches. It rests on these two models of one pin,
  so it is UNCONFIRMED. Writing it needs the SDK model to record whether a method reaches a model: today an unreached
  model reads as `response` (`IModelDefinition.wireUse`). Owner: F23 (M5), parity fix rounds.
- Go 4d (2026-12-06) searched every pin with a committed config and spec for a second case and found none; not
  implemented ([part 23](go-output-observed-v1-23.md), section 2).

<!-- source: 03-stainless-reference/go-output-observed-v1-21.md -->

## Go output observed (v1, part 21): the Go SDK's `ci.yml`

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[20](go-output-observed-v1-20.md). The keys H (hypeman-go), O (OneBusAway go-sdk) and K (knock-go), the citation form and
the provenance rule of part 1 apply. Everything is paraphrased, and nothing was executed. The three files are read in
stainlex's pinned reference cache: `test/reference/.cache/{hypeman-go-0.21.0,onebusaway-go-1.16.0,knock-go-1.5.0}-source/.github/workflows/ci.yml`,
pinned in each fixture's `reference.json` (include rule `^[.]github/workflows/ci[.]yml$`) by `pnpm reference:fetch`
(M5b task 466, fix round 1). It corrects the recon summary of part 1 ("CI"), whose cited line ranges were not the
files'.

**Provenance, 2026-12-06.** The first draft of this page read the three files directly through the GitHub API, outside
the pinned-fetch route. That read is replaced by the pinned fetch of the same date: the three fixtures were re-pinned
with the new include rule, no existing file's SHA-256 moved, and the cached bytes are identical to the bytes first read,
so no citation and no output changed.

### 1. What the three files hold

H and O are the same 82-line file but for the hosted repository's name and the quote style of the branch filters
(H single quotes, O double). K is an older 43-line form.

| Shape | H and O | K |
|---|---|---|
| Triggers | `push` on every branch but a list of excluded generator branches (`integrated/**`, `stl-preview-head/**`, `stl-preview-base/**`, `generated`, `codegen/**`, with `codegen/stl/**` re-included), and `pull_request` with `branches-ignore` of the two preview branches (O `:2-15@f279718`) | `push` with `branches-ignore` of `generated`, `codegen/**`, `integrated/**` and the two preview branches; no `pull_request` (K `:2-9@4b86a0d`) |
| `build` job | uploads a tarball to the hosted package service with an OIDC token, only in the hosted generator's own repository (O `:18-48`) | none |
| `lint` job | `timeout-minutes: 10`, `name: lint`, a runner that is a hosted runner in the hosted generator's repositories and `ubuntu-latest` elsewhere, and `if: github.event_name == 'push' \|\| github.event.pull_request.head.repo.fork`; then checkout, a step named `Setup go` on `actions/setup-go` with `go-version-file: ./go.mod`, and `Run lints` running `./scripts/lint` (O `:49-64`) | the same job with no `if:` (K `:12-26`) |
| `test` job | the same head, then checkout, `Setup go`, `Bootstrap` running `./scripts/bootstrap` and `Run tests` running `./scripts/test` (O `:65-82`) | the same with no `if:` (K `:27-43`) |
| Action references | pinned by commit: `actions/checkout@de0fac2e4500dabe0009e67214ff5f5447ce83dd # v6.0.2`, `actions/setup-go@40f1582b2485089dde7abd97c1529aa768e1baff # v5.6.0` (O `:56,59`) | tags: `actions/checkout@v4`, `actions/setup-go@v5` (K `:18,21`) |

All three agree on the two jobs' names, `timeout-minutes: 10`, the `Setup go` step on Go read from `go.mod`, the step
names and the scripts each step runs. None has a version matrix.

### 2. What the Go target writes from it

- **Written as H and O have it:** the `lint` and `test` jobs with `timeout-minutes: 10`, the fork `if:`, the
  commit-pinned actions with their tag comments, the step names, and `ubuntu-latest`.
- **Not written (P8):** the `build` job, its OIDC token and upload, and the hosted runner choice.
- **Stainlex's own (UNCONFIRMED):** the branch filters. The excluded branches are the hosted generator's own working
  branches; H and O exclude them and K excludes a subset. The Go target writes `push` on every branch and a bare
  `pull_request`, as the Python target's `ci.yml` does (F22), so a customer branch named like one of them is still
  tested. The alternatives are O's exact lists or K's `branches-ignore`.

<!-- source: 03-stainless-reference/go-output-observed-v1-22.md -->

## Go output observed (v1, part 22): a correction to UNCONFIRMED item 13

**Stainlex** is the open-source SDK generator with the full functionality of Stainless. This is a dated note that
corrects item 13 of [Go output observed](go-output-observed-v1.md), kept on its own page because that page is at its
400-line budget. The original item is left as written.

### Note, 2026-12-06 (M5b task 471)

Item 13 recorded, from a raw diff of 2026-11-10, that K's and O's root `field.go` differ and so "only `internal/param`
is shown identical". That diff was taken before normalising the module path and the root package name, which differ
between SDKs. [Part 3](go-output-observed-v1-3.md), "The fixed-runtime re-diff" (2026-11-13), normalises both and
re-diffs:
- **K and O `field.go` are identical once normalised:** 0 lines, and L against O is 0 lines too. So are
  `internal/param/field.go`, `internal/apijson/{field,port,registry}.go`, `internal/apiform/form.go` and
  `internal/apiquery/query.go`.
- **The other codecs still differ between K and O** (`apiform/{encoder,tag}.go` 4 and 28 lines, `apijson/{encoder,tag}.go`
  20 and 28, `apijson/decoder.go` 6, `apiquery/{encoder,tag}.go` 21 and 6, `testutil` 4). Part 3 opens each: three
  refactors and two behaviour changes, a vintage change that A and H share.
- **L, an independent SDK of O's vintage, equals O in every v1 runtime file but `internal/apijson/decoder.go`** (8
  lines, the strict-mode guard). So O's v1 runtime is admitted by identity under clause (a) of the
  [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.2, and the question item 13 left open is answered.
  The M5 design's index entry records the same: K and O `field.go` identical once normalised.
- **Task 453 wrote the v1 runtime to O on that basis** (part 3, "The v1 runtime's evidence"; [F23](../02-spec/f23-go.md)).

<!-- source: 03-stainless-reference/go-output-observed-v1-23.md -->

## Go output observed (v1, part 23): Go keeps a declared model's name beside a resource class; Go leaves out a declared model no method reaches

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[22](go-output-observed-v1-22.md). The keys H (hypeman-go), A (anthropic-sdk-go), P (openai-go), L (lithic-go),
O (OneBusAway go-sdk) and K (knock-go), the citation form and the provenance rule of part 1 apply. Everything is
paraphrased, and nothing from the repositories was executed. The sources were read in stainlex's pinned reference cache
(`test/reference/.cache`) and the committed real configs (`test/fixtures/config/real`). Task 639's Go part 4d (M7
parity round 4) acts on section 1, and its fix round 1 on section 2 (D113).

### 1. Go never takes the class-clash rename of a declared model

**What stainlex did.** The SDK model renames a declared model whose name is also a resource's class name
(`ModelDeclarationService.renameClassClashes`, M5c task 494; stainlex-own, UNCONFIRMED, D38). TypeScript needs that
rename, because a parent namespace would export the name twice. TypeScript round 4b (task 639) exempts only a model
named like its own top-level resource's class, so part 20 section 3 left three hypeman-go rows: `SnapshotSchedule2`
and the two `InstanceSnapshotScheduleService` signatures that return it.

**What the Go pins show.** A Go service is always `<Name>Service`, so a model never shares a resource's Go name. The
pins keep the model's name in both shapes the rename covers:
- A model declared on a resource and named like that resource's sub-resource class. H declares
  `instances.models.snapshot_schedule` beside the sub-resource `instances.subresources.snapshot_schedule`
  (hypeman stainless.yml:86, 125@ebac695). H writes `type SnapshotSchedule struct` (instance.go:1184@8dd4897) beside
  `type InstanceSnapshotScheduleService struct` (instancesnapshotschedule.go:24@8dd4897).
- A model declared on a sub-resource and named like that sub-resource's own class. knock's config declares
  `recipients.subresources.channel_data.models.channel_data` (knocklabs/docs data/specs/api/stainless.yml@7f0146c, and
  @a8ce496 alike). K writes `type ChannelData struct` (recipientchanneldata.go:34@4b86a0d) beside
  `type RecipientChannelDataService struct` (recipientchanneldata.go:20@4b86a0d). This is supporting evidence only:
  K's config hash is not matched to either committed config.
- No Go pin (A, H, K, L, O, P) writes a type `<X>2` beside a service `…<X>Service`.

O's and H's other declared models clash with no resource class. A, L and P have no committed config, so only their
output was searched.

**Controller ruling (2026-12-06).** Go keeps the original name where the Go pins show it; TypeScript keeps its rename.

**What stainlex does now (task 639 Go 4d).**
- The SDK model records the name a model had before the rename, `IModelDefinition.nameBeforeClassRename` (`null` when
  it was not renamed). Its `name` and TypeScript's and Python's output are unchanged.
- The Go target renames each such model back everywhere the model is named
  (`GoNamingService.toModelWithDeclaredClassNames`, through writer-kit's `ModelRenameService`). That covers references,
  aliases, `param_model` links, compositions, union variants and nested-name roots. The writer, the shape finder, the
  language profile (`applyNamingOverrides`, so `api.md` agrees) and the conformance driver all read the renamed model.
- The SDK model's `Name/Collision` warning for the rename is still raised on a Go-only build. It is right for
  TypeScript, and the SDK model is shared.
- Only declared models are restored. An inferred method type name or a normalizer V2 shared name numbered against a
  resource class (F7, M5c task 494) keeps its number in Go too. No pin shows either case, so it is unmeasured.

### 2. Declared models no method reaches: one pin, adopted for Go (D113)

**What H shows.** hypeman's config declares `builds.models.build_policy` and `instances.models.port_mapping`
(stainless.yml:196, 90@ebac695), so they are not spec-only schemas. No `$ref` from any configured method reaches
either schema (hypeman openapi.yml@ebac695). H writes neither model nor its enum. stainlex writes both, which makes 8
check-2 rows.

**The search for a second source (2026-12-06).** For each pin with a committed config and a pinned spec, the configured
methods' `$ref` closure was compared with the declared models:

| Pin | Declared models | Unreached | Unreached written? |
|---|---|---|---|
| H (Go), config and spec `ebac695` | 48 | `BuildPolicy`, `PortMapping` | no |
| hypeman-ts (TypeScript), config and spec `9f6b1712` | 40 | the same two | **yes** (src/resources/builds.ts:157; src/client.ts:102@22f83f9) |
| O (Go) and onebusaway-python | 2 | none | — |
| isaacus TypeScript and Python | 19 | none | — |
| grid-js-sdk (TypeScript) | 58 | none | — |
| honcho-python | 12 | none | — |
| lumaai-python | 1 | none | — |

- K is tier D: its spec is not pinned, so reachability cannot be read.
- A's compile config is derived from its TypeScript `api.md` (its header says so), so it is no evidence.
- L and P have no committed config.
- No `force_generation` is set on either hypeman model.

The config reference describes `resources.*.models.*.force_generation` as generating a model even when no endpoint uses
it ([config reference, resources](config-reference-resources.md)), which implies that some target leaves such a model
out by default. hypeman-ts writes both models anyway, so the default is not the same in every target.

**Status.** "Go leaves out a declared model no method reaches" rests on two models of one pin, so it is UNCONFIRMED.

**Ruled and built (2026-12-06, [D113](../06-decisions/decision-log-phase-2.md), task 639 Go 4d fix round 1).** The user
adopted the rule for Go, with a phase 3 re-check against more Go pins.
- **The fact.** The SDK model records `IModelDefinition.isReachedByMethod` beside `wireUse`
  (`ModelWireUseService.recordWireUse`). A model is reached when any of these holds:
  - a request or response type of some method names it, at any depth;
  - a request names it before its `param_model` swap;
  - it is a method's body model, flattened or not, which keeps H's `StandbyInstanceRequestParam`;
  - it is the event of a `text/event-stream` response no `streaming` block configures, which keeps H's `BuildEvent`
    (build.go:83, 165@8dd4897);
  - for an alias, its target is reached (UNCONFIRMED: no pin shows an unreached alias);
  - a bound operation names it anywhere in the spec (its path item's parameters, an error response, an envelope
    `unwrap_response_fields` removes, or a schema the model's `deduplicate` lists as its copy, fix round 3) (fix round 2 ruling, conservative: no pin shows either case, so Go writes such a model as before D113;
    UNCONFIRMED, for the phase 3 re-check).
- **Unlisted webhook operations.** A webhook operation that `event_types` does not list is not bound, so the models
  only it names are unreached and Go leaves them out. UNCONFIRMED; owner phase 3, re-checked with D113.
- **Forced closure (fix round 2).** `isReachedByForcedModel` is the same closure from each `force_generation: true` model, so
  a model only a forced model names is written with it, as before D113; a forced alias seeds the walk with its target.
- **Go.** The writer drops a declared model that neither a method nor a forced model reaches (`isWrittenModel`)
  before anything is written, so its struct, enum type and constants go. The profile's `listWrittenModels` applies the
  same rule, so `api.md` agrees.
- **`force_generation`.** It was already read (`IModelDefinition.isForced`, an honoured key) and changed no output.
  Go now honours it: a forced model is written though unreached.
- **Other targets.** TypeScript and Python read neither fact and write every model, as hypeman-ts does.
- **Result.** hypeman-go's check 2 goes from 8 to 0.
- **A side effect on anthropic-sdk-go, which stays refused.** stainlex's derived anthropic config links no
  `stream_event_model`, so `MessageStreamEvent`, its six member events, and the deltas only they reach are unreached
  and left out. Their 10 refusals go (91 to 81). A writes those types (for example `type MessageStreamEventUnion`).
  Its real config is not published, so whether it links them is unknown. If the derived config is ever built for
  parity, it would need a `stream_event_model` taken from evidence, or those types would be missing. **Owner:** phase 3,
  re-checked with D113 against the real config if it is ever published (anthropic-go is phase 3's under D112).

<!-- source: 03-stainless-reference/go-output-observed-v1-3.md -->

## Go output observed (v1, part 3): the M5b evidence

This page continues [Go output observed (v1)](go-output-observed-v1.md) and its
[part 2](go-output-observed-v1-2.md). Part 1 holds the keys A, H, K and O, the citation form (`path:line@sha7`) and
the provenance rule; they apply unchanged. This page is the output of M5 task 440. It records:
- two new surface-only pins;
- a re-diff of the fixed runtime set;
- the provenance of A's SSE event switch;
- the Go licence;
- a verdict for each row of the Go list in [M5 design](../07-implementation/phase-2/m5-design-v1.md) §5.

Everything is paraphrased. Nothing from these repositories was executed.

### New pins

Both are surface-only (no spec, no parity claim). They were pinned with `pnpm reference:fetch` and are hash-checked
against their committed `reference.json`. Each uses OneBusAway's seven `include` patterns: every `.go` file outside
`examples/`, plus `internal/`, `packages/`, `lib/`, `tests/` and `scripts/`, `go.mod`, `go.sum`, `.stats.yml`,
`README.md` and `api.md`.

| Key | SDK, ref | Version | Surface | Fixture | Files |
|---|---|---|---|---|---|
| L | `lithic-com/lithic-go` at `008aeaf` | v0.116.0, tag `v0.116.0`, released 2026-08-03 | v1 (`internal/param`) | `test/reference/lithic-go-0.116.0/` | 174 |
| P | `openai/openai-go` at `e75e3aa` | `internal/version.go` reads 3.50.0; the commit is untagged | v2 (`packages/param`) | `test/reference/openai-go-e75e3aaf/` | 279 |

**How each SHA was chosen.**
- **L.** GitHub's releases list for lithic-go has v0.116.0 (2026-08-03) as the only release in early August 2026; the
  next one is v0.117.0 (2026-08-31). `git ls-remote` resolves the tag `v0.116.0` to `008aeaf`.
- **P.** GitHub's commits list with `until=2026-08-12T00:00:00Z`, which returns the newest commit dated before the
  cut-off, gives `e75e3aa`. Its author and committer dates are both 2026-08-11T16:57:41Z. It is a human-authored
  commit (PR #764). `git ls-remote --tags` shows no tag on it, so the fixture is named by its SHA, as untagged
  fixtures already are.

#### P is not admissible evidence

At `e75e3aa`, P's `.go` files carry these first lines:
- **180** carry a "generated by Castiron" banner;
- **9** carry the Stainless banner: `auth_test.go`, `default_http_client.go`, `internal/apierror/apierror.go`,
  `internal/requestconfig/requestconfig.go`, `internal/version.go`, `option/middleware.go`, `option/requestoption.go`,
  `packages/pagination/pagination.go` and `packages/ssestream/ssestream.go`;
- the rest have no banner.

The M4 rule ([M4 design](../07-implementation/phase-2/m4-design-v1.md) §3.4) counts a file only from a release made
before any generator switch. This tree is an untagged commit made after openai-go's Go output had already moved to
Castiron. So **no P file is admitted**, not even the nine Stainless-bannered ones: nothing shows they are unchanged
since the last Stainless release.

The M4 rule dates OpenAI's switch to 2026-08-12, but openai-go's Go tree was already mostly Castiron-bannered on
2026-08-11. When the switch landed in this repository is UNCONFIRMED. Finding it would need a walk of the history,
which this task's network allowance does not cover.

P is recorded below only as an observation, never as evidence. One observation: its module path ends in `/v3`
(P:go.mod:1@e75e3aa). It is not admitted, so the `/vN` rule stays UNCONFIRMED.

#### L is Stainless output

- 141 of L's `.go` files carry the Stainless banner, and none carries Castiron's.
- The 21 unbannered files are the v1 fixed runtime set: `field.go`, `internal/{apiform,apijson,apiquery,param,testutil}`,
  and `integrations/pagination/main.go`.
- L's `go` directive is 1.22 (L:go.mod:3@008aeaf). That is O's value, which corroborates 1.22 as the v1 default
  ([M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.3).

### The fixed-runtime re-diff

**Method.**
1. For each SDK, normalise the module path and the root package name: the `package` line, and the `<pkg>.`
   qualifiers. stainlex's runtime uses `stainlex.invalid/runtime` and `stainlexsdk`.
2. Diff the two files line by line.

A count is lines removed plus lines added; 0 means identical.

#### v1: K, O and L

| File | K vs O | L vs O |
|---|---|---|
| `field.go` | 0 | 0 |
| `internal/param/field.go` | 0 | 0 |
| `internal/apijson/{field,port,registry}.go` | 0 | 0 |
| `internal/apiform/form.go`, `internal/apiquery/query.go` | 0 | 0 |
| `internal/apiform/encoder.go` | 4 | 0 |
| `internal/apiform/tag.go`, `internal/apijson/tag.go` | 28 each | 0 |
| `internal/apijson/encoder.go` | 20 | 0 |
| `internal/apijson/decoder.go` | 6 | **8** |
| `internal/apiquery/encoder.go` | 21 | 0 |
| `internal/apiquery/tag.go` | 6 | 0 |
| `internal/testutil/testutil.go` | 4 | 0 |
| `option/middleware.go`, `default_http_client.go` | O only | 0 |

These results bear on the design's table in three ways.
- **The two rows the brief names are confirmed.** K and O are identical for `field.go` and `internal/param`: 0 lines.
  So are `apijson` `field`/`port`/`registry`, `apiform/form` and `apiquery/query`.
- **The K→O codec deltas are not refactors only.** Opening each diff shows three refactors and two behaviour changes.
  - **The refactors:**
    - the `typ` field rename;
    - explicit returns;
    - the `api` struct tag, read by `parseApiStructTag`.
  - **Behaviour change 1: sjson key escaping.** O adds `EscapeSJSONKey`, which escapes sjson's path characters in a
    literal key. It is used when extra fields are written and when a union discriminator is read
    (O:internal/apijson/encoder.go:23@f279718). A and H have it too, so it is a vintage change under clause (b).
  - **Behaviour change 2: the `indices` query format.** K panics with "not supported yet" for the `indices` array
    format (K:internal/apiquery/encoder.go:234-235@4b86a0d). O encodes it as `key[i]`
    (O:internal/apiquery/encoder.go:234-240@f279718). A and H, both v2, still panic (A:internal/apiquery/encoder.go:305-306@80df704;
    H:internal/apiquery/encoder.go:305@8dd4897).
  - The testutil delta is the mock-server wording: K says "Prism", O does not.
- **L makes O's vintage admissible by identity.** L, an independent SDK of O's vintage, is identical to O in every
  v1 runtime file except one. So clause (a) now admits O's v1 runtime directly, not only through clause (b).
  - The exception is `internal/apijson/decoder.go`, in the time decoder. Every pin (K, O, L, H, A and stainlex) has
    the same fallback when a time value fails its declared format. It tries seven alternative date and time layouts,
    then errors that the string cannot be parsed leniently (O:internal/apijson/decoder.go:617-640@f279718;
    L:internal/apijson/decoder.go:617-641@008aeaf).
  - The difference is the strict-mode guard in front of the fallback.
    - O, K, H, A and stainlex return the original parse error at once when decoding is strict
      (O:internal/apijson/decoder.go:617-619@f279718; H :630@8dd4897; A :647@80df704).
    - L drops that guard. In its place is a comment saying the layouts give the same `time.Time`, so the value is not
      marked loose (L:internal/apijson/decoder.go:617-621@008aeaf).
    - So in L, a strict decode still tries the alternative layouts. Strict decoding is what union discrimination uses,
      so this can change which variant a union picks.
  - L is the only pin without the guard. That is single-source and UNCONFIRMED, so the v1 vintage stays O.
  - This is the case design decision 3 anticipated: one runtime file to re-diff, and no gate affected.

#### Common and v2: stainlex, H, A and O

**stainlex against H.** Every file of `packages/targets/go/runtime/` is 0 lines from H, except three:

| File | Changed lines | Why |
|---|---|---|
| `client.go` | 59 | the `stainlex:slot client` marker in place of H's resource fields and constructor |
| `internal/requestconfig/requestconfig.go` | 17 | the User-Agent name, and the `config-fields` and `clone-fields` slots in place of H's per-SDK fields |
| `option/requestoption.go` | 17 | the `client-options` slot in place of H's environment and API-key options: 1 marker line removed and 14 of H's lines added. The other 2 lines are the package name inside a doc comment (line 18) |

The exceptions are the slot templates part 2 describes.

*Fix, 2026-11-13:* the `requestoption.go` count was 19, and is now 17 by a plain line diff. The normalisation renames
the module path, the `package` line and the `<pkg>.` qualifiers, but not the package name in prose. Normalising the
prose too gives 15.

**stainlex against O**, for the files the two share: `default_http_client.go` 0 and `option/middleware.go` 0.

**H against O**, for the common files: `default_http_client.go`, `option/middleware.go` and
`internal/testutil/testutil.go` are all 0. This confirms the design's (a) row for these files.

**H against A** reproduces part 2's counts exactly.
- `apiform`, `apijson` and `apiquery` encoders: 4 each.
- `apijson/decoder.go`: 21. `apijson/registry.go`: 8.
- The `encoding/json` files: `encode` 21, `indent` 17, `stream` 53, `time` 2. `opt.go` is H only.
- `packages/param/encoder.go`: 4.
- `field.go`, `packages/param/{null,option,param}.go`, `packages/respjson`, `internal/paramutil/{field,union}.go`,
  `internal/testutil/testutil.go` and the other `encoding/json` files: 0.
- `packages/jsonl/jsonl.go`: A only.
- `packages/ssestream/ssestream.go`: 27 (next section).

The design's v2 rows stand as written.

**A correction to part 1.** Part 1 lists `packages/ssestream` in the unbannered fixed runtime set. In fact
`packages/ssestream/ssestream.go` carries the Stainless banner in A, H and P (A:packages/ssestream/ssestream.go:1@80df704;
H:packages/ssestream/ssestream.go:1@8dd4897).

### A's SSE event switch

**`git log -S` was not run: UNCONFIRMED.** The pinned caches hold no `.git`. This task's network allowance covers
only the fixture fetches and choosing SHAs, not a clone or a walk of the history. So whether the switch arrived in a
`stainless-app[bot]` codegen commit is not shown.

**What the pins do show.**
- **A.** `Stream.Next` switches on the event type (A:packages/ssestream/ssestream.go:153-175@80df704):
  - `completion` and the six `message_*` and `content_block_*` events decode the data;
  - `ping` is skipped;
  - `error` stops with an error that carries the raw data;
  - any other event type falls through and is skipped.
- **H.** H's `Next` has no switch. Every event's data is decoded (H:packages/ssestream/ssestream.go:152-158@8dd4897).
  The 27-line A-against-H difference is exactly this switch and its `fmt` import.
- **P** (not evidence). P has a different, API-specific body: a `[DONE]` sentinel, an `error` field check, and
  `thread.`-prefixed event synthesis (P:packages/ssestream/ssestream.go:185,201@e75e3aa).
- **A's Python sibling.** anthropic-sdk-python branches on the same event set: `completion`, the six message events,
  `ping` and `error` (`src/anthropic/_streaming.py:85-105@40155da`).

**Verdict.**
- The file is bannered, so it is admitted by banner.
- The switch's content varies with the API, and it matches the same API's Python SDK. That is consistent with
  generation from a per-API streaming configuration (F14's `on_event`), but it is not proof. Whether the switch is
  codegen or hand-written stays **UNCONFIRMED**, and it is single-source.
- Task 456 writes the event handling fresh to the F14 contract from the fixture's configuration, and does not mirror
  A's cases.

### The Go licence

- **Go 1.27.3.** The text is at `C:/Program Files/Go/LICENSE`, SHA-256
  `911f8f5782931320f5b8d1160a76365b83aea6447ee6c04fa6d5591467db9dad`. It carries a "Copyright 2009 The Go Authors"
  notice and three conditions:
  - keep the notice in source redistributions;
  - reproduce it in the documentation of binary redistributions;
  - do not use the name of Google LLC or of the contributors to endorse derived products without permission.

  It then disclaims all warranties and liability. That is the three-clause BSD form. The skeleton's
  `internal/encoding/json/LICENSE` is byte-identical to it (same MD5).
- **Go 1.24.0: UNCONFIRMED.** No Go 1.24.0 toolchain is on this machine. The Go module cache holds no
  `golang.org/toolchain` module, and the seed list (`tools/seeds/go-modules.txt`) has none. So the 1.24.0 text could
  not be read within this task's network rule.
  - Whether it is byte-identical to 1.27.3's is not asserted.
  - Task 447 reads it from task 465's seeded toolchain module, or the controller authorises a pinned fetch.

*Update, 2026-11-14 (task 447):* the user's online `pnpm seed:go` (ON-68) seeded
`golang.org/toolchain@v0.0.1-go1.24.0.windows-amd64` and `…-go1.22.12.windows-amd64`, which confirms the toolchain
module name the seed tool uses. The 1.24.0 module's `LICENSE` has SHA-256
`911f8f5782931320f5b8d1160a76365b83aea6447ee6c04fa6d5591467db9dad`, so it is byte-identical to Go 1.27.3's. The
1.24.0 text is no longer UNCONFIRMED. Whether Stainless ships the text beside its fork stays unobserved.

The same module shows how H's fork relates to the Go 1.24.0 release, by a diff with the module path normalised:
- `fold.go`, `scanner.go`, `tables.go` and `tags.go` are byte-identical to the release.
- `decode.go` differs at its `SHIM()` points and its vendoring note, and in one doc paragraph the release lacks. That
  paragraph says an `Unmarshaler` treats `null` as a no-op by convention
  (H:internal/encoding/json/decode.go:120-122@8dd4897). H's note calls its base a "pre-release", which fits.
- `encode.go` writes the `String` case of `isEmptyValue` apart from the array, map and slice case; the release joins
  them. The behaviour is the same.
- Of H's `SHIM()` points, only `reflect.Type.OverflowInt` and `OverflowUint` (Go 1.23) stop the release building on
  Go 1.22.12. `reflect.TypeFor` and `base64.Encoding.AppendEncode` are Go 1.22.

### Verdicts: design §5, the Go list

"Found" means a pinned, admissible source shows the shape. "Not found" keeps the row at "phase 3, re-check on new
evidence" with its diagnostic.

| # | §5 row | Verdict | Evidence |
|---|---|---|---|
| 1 | WebSockets | **Not found** | None in K, O, L, H or A. P has `realtime/`, but P is not admissible |
| 2 | Webhooks | **v1: found (L, by banner). v2: not found** | See [Webhooks (v1, L)](#webhooks-v1-l). P's `webhooks/` is not admissible, and no v2 pin has webhooks |
| 3 | Environments beyond `WithEnvironment<Name>` | **Not found. The rule itself is corroborated** | L has `WithEnvironmentProduction` and `WithEnvironmentSandbox`, each a doc comment and a call that sets the default base URL (L:option/requestoption.go:262-274@008aeaf). Production is the default in `DefaultClientOptions`, after the HTTP client (L:client.go:63@008aeaf). Nothing goes beyond the rule |
| 4 | OAuth shape | **Not found** | None in K, O, L, H or A. P's `auth/` is unbannered and post-switch |
| 5 | v1 SSE streaming | **Not found** | K, O and L have no `ssestream` and no streaming method. The pinned `anthropic-sdk-go-0.2.0-alpha.5` holds only `api.md`, `.stats.yml` and scripts: its `api.md` lists stream event types but no streaming method. It is also an older vintage than K, so it could show only that a shape existed, and does not admit one. **The Go v1 floor is therefore 87, which needs the controller** (Go plan, correction 3) |
| 6 | `code_style: v2_migration` | **Not found** | No pin carries its `stainless.yml`, so the option's effect cannot be observed |
| 7 | The six `NotYetHonoured` options | **Not found, all six** | No pin carries its config, so no option's effect can be told from its default. **(a)** `union_property_getters`: not found. **(b)** `subtle_union_naming`: not found. **(c)** `remove_params_suffix`: not found; L keeps the default `Params` suffix (`CardNewParams`). **(d)** `path_param_encoding`: not found; only its default is observed (row 9). **(e)** `x-stainless-nominal`: not found. **(f)** `x-stainless-go-rename-response-model`: not found |
| 8 | NDJSON bodies | **Not found** | L has no `jsonl` or `ndjson`. A's `packages/jsonl` is response-side and A-only (§3.0.2 clause (c)). P is not admissible |
| 9 | Path-parameter escaping | **Found: the default applies no escaping** | See [Path parameters](#path-parameters). This settles part 1's UNCONFIRMED 4 for the default only |
| 10 | The digit-leading enum rule | **v1: found (L). v2: still single-source (A)** | See [Digit-leading enum values](#digit-leading-enum-values) |

**Counts.**
- Found: 3 rows wholly or in part. Webhooks and digit-leading enums are found for v1 only; path escaping is found as
  the default only.
- Corroborated, nothing new: 1 row (environments).
- Not found: 6 rows (WebSockets, OAuth, v1 SSE, `v2_migration`, the six options, NDJSON).

#### Webhooks (v1, L)

- **Admitted by banner.** `webhook.go` carries the Stainless banner (L:webhook.go:1@008aeaf). No other admissible
  SDK has webhooks, so this is one instance. Each line's codegen origin is UNCONFIRMED (no `git log -S`).
- **The service.** `WebhookService` holds `Options`; `NewWebhookService(opts...)` builds it; the client exposes it as
  `Webhooks` (L:webhook.go:19-36@008aeaf; L:client.go:56@008aeaf). Its methods:
  - `VerifySignature(payload []byte, headers http.Header, secret string, now time.Time) error` builds a verifier from
    the secret and verifies the payload against the headers (L:webhook.go:41-47@008aeaf). The `now` argument is
    accepted but never used.
  - `Parse(payload, headers, opts...) (*ParsedWebhookEvent, error)`:
    1. It merges the service's options with the call's.
    2. It reads the webhook secret from the resolved request config. If none is set, it returns an error naming the
       `WebhookSecret` option.
    3. It verifies the payload with the current time, then unmarshals it (L:webhook.go:49-69@008aeaf).
  - `ParseUnsafe(payload)` unmarshals without verifying (L:webhook.go:71-78@008aeaf).
- **The event types.** Each event is `<Name>WebhookEvent`, a v1 response struct with its `xxxJSON` metadata. It
  implements an unexported `implementsParsedWebhookEvent()`. 66 types do: the 63 `*WebhookEvent` types, plus
  `ParsedWebhookEventKYBPayload`, `ParsedWebhookEventKYCPayload` and `ParsedWebhookEventLegacyPayload`
  (L:webhook.go:6363,6628,6806@008aeaf). `ParsedWebhookEvent` is a flattened struct
  of every variant's properties, with `AsUnion()`. The union interface `ParsedWebhookEventUnion` is registered with an
  empty discriminator, one `apijson.UnionVariant` per event (L:webhook.go:5052,6043-6050@008aeaf).
- **Config and environment.**
  - `option.WithWebhookSecret(value)` is a *pre-request* option that sets `WebhookSecret` on the request config
    (L:option/requestoption.go:284-290@008aeaf; L:internal/requestconfig/requestconfig.go:226,601@008aeaf).
  - `DefaultClientOptions` reads `<PREFIX>_WEBHOOK_SECRET` (`LITHIC_WEBHOOK_SECRET`) after the API key
    (L:client.go:70-72@008aeaf).
- **A third-party dependency.** Verification comes from the `standard-webhooks` Go library, which `go.mod` requires
  at v0.0.1 (L:go.mod:6@008aeaf). That module is not in `tools/seeds/go-modules.txt`, so the offline `GOPROXY` would
  need it before task 459 could build this shape.
- **Docs.**
  - The README has a "Webhooks" section with verified and unverified parsing examples
    (L:README.md:361-395@008aeaf).
  - `api.md` lists `VerifySignature` under "Webhooks" (L:api.md:630-634@008aeaf).
  - A second "Webhooks" heading lists the event types (L:api.md:931@008aeaf).

#### Path parameters

The default applies no escaping in any admissible SDK.
1. A resource method builds the path with `fmt.Sprintf` and the raw argument (L:card.go:70@008aeaf; K, O and H as
   part 1 records). No `url.PathEscape` appears anywhere in L.
2. `NewRequestConfig` passes the string to `http.NewRequestWithContext`
   (O:internal/requestconfig/requestconfig.go:151@f279718; L :151@008aeaf; H :154@8dd4897).
3. At execution, the request URL is resolved against the base URL with `BaseURL.Parse`, after leading slashes are
   trimmed (O :393@f279718; L :394@008aeaf; H :389@8dd4897).

These lines are identical in v1 (O, L) and v2 (H). So a path value is never escaped by the SDK: a `/`, `?` or `#` in
it changes the URL's structure.

How each character fares is then Go's `net/url` behaviour. That is an inference from the standard library, not
observed in a pin: **UNCONFIRMED**. What `path_param_encoding` changes when it is set stays unobserved (row 7(d)).

#### Digit-leading enum values

L's bannered v1 files name a digit-leading value `<EnumTypeName><PascalValue>`, with **no** property name inserted:
- `"7D"`, `"30D"`, `"90D"` give `…ParametersInterval7D` and so on (L:authrulev2.go:3005-3007@008aeaf);
- `"2_DAY"` gives `CardNewParamsShippingMethod2Day` (L:card.go:1436@008aeaf);
- `"3DS_AUTHENTICATED"` gives `CardholderAuthenticationLiabilityShift3DSAuthenticated` (L:transaction.go:315@008aeaf).

Two things stay open.
- **Casing.** Whether the casing of a digit-led segment follows a rule is **UNCONFIRMED**: `DAY` becomes `Day`, while
  `3DS` and `7D` keep their capitals.
- **v2.** A's `CacheControlEphemeralTTLTTL5m` (part 1, "Naming") is still the only v2 instance, and it does insert the
  property name. Whether v1 and v2 differ here, or A is customised, is UNCONFIRMED.

**A finding for the controller.** The Go plan's correction 5 (task 442) refuses every digit-leading value, on the
basis of part 1's UNCONFIRMED 5. For v1, L now shows the name form. The casing of digit-led segments is still open.

### UNCONFIRMED (this page)

1. When openai-go's Go output moved to Castiron. P's tree was already mostly Castiron-bannered on 2026-08-11.
2. The `/vN` module-path rule (P's `/v3` is not admitted).
3. Why L drops the strict-mode guard before the time-layout fallback in `apijson/decoder.go`: a vintage change, or
   L's own edit.
4. The codegen origin of each line of L's `webhook.go`, and of A's SSE event switch (no `git log -S`).
5. Go 1.24.0's licence text.
6. Per-character path behaviour (an inference from `net/url`), and the effect of `path_param_encoding`.
7. The casing rule for digit-led enum segments, and the v2 digit-leading rule.

### Update, 2026-11-13: the other common files, H against O (task 445)

The re-diff above compared H and O only for `default_http_client.go`, `option/middleware.go` and
`internal/testutil/testutil.go`. M5 task 445 diffed the rest of the design's common list the same way (module path and
package name normalised; count is lines removed plus added). Four of them are **not** identical:

| File | H vs O | What differs |
|---|---|---|
| `internal/apiform/form.go` | 0 | |
| `internal/version.go` | 2 | the version number only |
| `option/requestoption.go` | 18 | the per-SDK environment and auth functions (H :262-275, O :262-281); O spells `interface{}` where H has `any` (O :171) |
| `internal/requestconfig/requestconfig.go` | 22 | the surface: v2 `URLQuery()` returns an error (H :118-122), v1 does not (O :119); v1 adds `UseDefaultParam` over `param.Field` (O :196-202); `APIKey` is per SDK; `interface{}` against `any` |
| `internal/apierror/apierror.go` | 23 | the surface: v2 keeps field metadata in `respjson` and has `Error.RawJSON()` (H :17-28); v1 has an `errorJSON` struct with its own `RawJSON()` (O :17-36); the message quotes the URL with `%q` in H and with `"%s"` in O |
| `aliases.go` | 58 | v2 declares `paramUnion` and `paramObj` (H :11-15); the rest are each SDK's `shared` aliases |

So the retry, header, timeout and error-dump lines of `requestconfig.go` are identical in H and O, which is what the
common runtime reproduces: retries at H :246-271, :273-326 and :363-378 (O :250-275, :277-330 and :367-382); the
`"window"` OS comparison at H :41 and O :42. The surface lines are each surface's own. stainlex writes the common files
to H's v2 shape until the v1 runtime (task 453) adds the v1 lines.

Part 2 left the debug log's header redaction in `option/middleware.go` UNCONFIRMED, because H has it and A does not.
O has it too (`O option/middleware.go:11-79@f279718`, identical to `H :11-79@8dd4897`), so it is H and O's shared
vintage, admitted under clause (a), and A's lack of it is the older vintage. Nothing in the file is H's alone.

### Update, 2026-11-13: the v1 runtime's evidence (task 453)

M5 task 453 writes the v1 runtime fresh to O. Its evidence, per file, is the re-diff table above ("v1: K, O and L"):
- **Clause (a), K = O = L (0 lines):** `field.go`, `internal/param/field.go`, `internal/apijson/{field,port,registry}.go`,
  `internal/apiquery/query.go`, and `internal/apierror/apierror.go` (K and O 0 lines, L and O 0 lines; checked by
  task 453 with the same normalisation).
- **Clause (b), O's codec deltas over K:** `internal/apiform/{encoder,tag}.go`, `internal/apijson/{encoder,tag}.go`,
  `internal/apiquery/{encoder,tag}.go`, and `internal/apijson/decoder.go`. The `typ` rename and `parseApiStructTag`
  are also in H and A (`H internal/apijson/tag.go@8dd4897`), so they are a vintage change. L is O in each, except
  the decoder's strict-mode guard, where the v1 runtime keeps O's.

The common files' v1 lines (`URLQuery` with no error, `UseDefaultParam`, the v1 `aliases.go`) are filled per
surface. O's `interface{}` spellings are kept as `any`, which is the same type and which O also uses
(`O field.go:23@f279718`).

**Two deliberate differences from O.** Both are stainlex's own, and are commented in the code.
1. **Copied index paths.** O builds each embedded field's index path with `append(index, i)`
   (`O internal/apijson/encoder.go:222@f279718`, and the same in `apiquery` and `apiform`).
   - Once a path's backing array has spare capacity, a sibling's append overwrites it. That first happens for a
     field embedded three levels deep, where the path has four elements.
   - At that depth O encodes one field's value under another's name, in JSON, in every query setting and in the
     form.
   - The v1 runtime copies each path, so the field is written under its own name. This is observable only for
     such a type. No pinned v1 SDK embeds more than one level deep, and none does it in a params type.
   - The decoder builds one-element paths per level, and does not alias in O either.
2. **Stable field sort.** O sorts the encoded fields with `sort.Slice` (`O internal/apijson/encoder.go:267@f279718`).
   The v1 runtime uses `sort.SliceStable`, so two fields with one JSON name keep their declared order.
   - The difference shows only in a struct of more than 12 encoded fields. Go's `sort.Slice` is an insertion sort,
     and so stable, up to 12.
   - A generated schema never declares a duplicate JSON name.

**`gjson` at v1.18.0 on v1.** O requires `github.com/tidwall/gjson` v1.14.4 (`O go.mod:6@f279718`). The v1 `go.mod`
requires v1.18.0, H's version (`H go.mod@8dd4897`). That is the only `gjson` in `tools/seeds/go-modules.txt`, so the
offline build resolves it. The local module cache also holds v1.14.2, but it is not in the seed list, so a clean
seed would not have it. The v1 runtime builds and passes its tests against v1.18.0. A v1-specific requirement set,
if one is wanted, is task 455's or 465's. The per-file citations are in `go-runtime-provenance.constant.ts`, keyed by surface.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and [part 2](go-output-observed-v1-2.md).
- [M5 design](../07-implementation/phase-2/m5-design-v1.md) §3.0.2 and §5, and the
  [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 440).
- [F23](../02-spec/f23-go.md).
- [Go output observed, part 4](go-output-observed-v1-4.md): the v1 types and params' evidence (task 454).

<!-- source: 03-stainless-reference/go-output-observed-v1-4.md -->

## Go output observed (v1, part 4): the v1 types and params

This page continues [Go output observed (v1)](go-output-observed-v1.md), [part 2](go-output-observed-v1-2.md) and
[part 3](go-output-observed-v1-3.md). Part 1 holds the keys K and O, part 3 the key L, and part 1 the citation form
and the provenance rule; they apply unchanged. Every file cited here carries the Stainless banner. Everything is
paraphrased. Nothing from these repositories was executed.

### The v1 types and params (task 454)

M5 task 454 writes the v1 types and params. Each shape and its pin, read at the pinned SHA:

| Shape | Evidence |
|---|---|
| Response struct: `json:"x"` with `api:"required"`, `api:"nullable"` or `api:"required,nullable"`; required fields first, then optional, each in wire-name order; `JSON xxxJSON` tagged `json:"-"` | `O agency.go:94-106@f279718`; `L account.go:131@008aeaf` |
| `xxxJSON`: one `apijson.Field` per field, then `raw`, then `ExtraFields`; the doc comment "… contains the JSON metadata for the struct [X]"; `UnmarshalJSON` (pointer receiver, named `err`) then `RawJSON` on the metadata | `O agency.go:108-131@f279718` |
| The metadata name lower-cases a leading initialism but for the capital that starts the next word | `L accountholder.go:878`, `authrulev2.go:255`, `lithic.go:15`, `card.go:641@008aeaf` |
| Params: every field `param.Field[T]`, `json:"x"` and `api:"required"`, same order; `MarshalJSON` is `apijson.MarshalRoot(r)`; no params field is tagged nullable in L | `L card.go:1181-1329@008aeaf` |
| String enum: doc, `type T string`, constants in member order, `IsKnown()` with one `case` | `O reportproblemwithstop.go:73-90@f279718`; declared: `L authrulev2.go:4566-4585@008aeaf` |
| Inline enum and union names: `<Owner><Property>`, a union ending `Union` | `O reportproblemwithstop.go:74@f279718`; `L card.go:971@008aeaf` |
| Response union: description, blank line, "Union satisfied by [A], [B] or [C]."; exported marker `Implements<Union>()`; `init()` with `apijson.RegisterUnion(..., "", ...)`, one `UnionVariant` per variant | `L card.go:967-988@008aeaf`; `L authrulev2.go:4515-4545@008aeaf` |
| A model variant's marker after its own methods | `L card.go:913@008aeaf` |
| `shared.UnionString`/`UnionInt`/`UnionFloat` (`gjson.String`, `gjson.Number`) and `UnionBool` (`gjson.True` and `gjson.False`) | `L shared/union.go:14-28@008aeaf`; `K shared/union.go:14@4b86a0d`, `K recipientpreference.go:140-147@4b86a0d` |
| Params form of a declared union: "Satisfied by [A], [B]." and `…UnionParam`, no registration; used as `param.Field[XUnionParam]` | `L authrulev2.go:4554-4560, 1186@008aeaf` |
| Params form of a declared object model, `<Model>Param`: the params struct's shape, under the model's description; after the model's response declarations when it has them, else alone with its inline enums (named for the model) after it; used as `param.Field[XParam]` | `L authrulev2.go:238, 444-457@008aeaf`; `L accountholder.go:679-698, 701-840, 2950@008aeaf` |
| `format:"uuid"` keeps a `string`; `format:"date-time"` is a `time.Time`; the tag follows `json` and `api` | `L account.go:129-131@008aeaf`; `L card.go:1203@008aeaf`; `L authrulev2backtest.go:206@008aeaf` |

*Fix, 2026-11-13 (task 454 review, I1).* Row 1's order, "required fields first, then optional, each in wire-name
order", is contradicted by L `account.go:129-137` (and its metadata at `:196-200`), where `token` leads the required
fields although `created` sorts first, and by O `route.go:95-97`, where `id` leads `agencyId`. The order written is:
required fields, then optional; in each group `id` and `token` first, then the rest in wire-name order. With those two
set aside, every response struct's groups in L and O are in wire-name order; params groups lead with `token` too
(L `hold.go:305-307`). Whether this is a rule of the two names or the specs' own order is **UNCONFIRMED**, as is which
leads when a struct has both.

**Still refused, UNCONFIRMED beyond the lines above.** A model of the `shared` package (`shared.CarrierParam`,
L `card.go:1215`), since no `shared/shared.go` is written yet (*dated 2026-11-22, task 451: v2 now writes `shared/shared.go`, [part 7](go-output-observed-v1-7.md); v1 still refuses it; dated 2026-12-05, task 636 B3-v1: v1 writes `shared/shared.go` for a shared response object, [part 15](go-output-observed-v1-15.md), but still refuses a shared params form such as `shared.CarrierParam`*); the formats `date`, `uri` and `byte`; and lists of
formatted items (`[]string` with `format:"uuid"`). *Dated 2026-12-04, task 636:* v1 now writes `date` (and the
numeric formats `int64`, `int32`, `double`, `float`), and maps; `uri`, `byte` and formatted list items stay refused
([part 11](go-output-observed-v1-11.md)).

**Refused, UNCONFIRMED rule.**
- **Unions of objects only.** L writes them as a flattened struct holding a private `union` field, with `AsUnion()`
  and an unexported marker (`L card.go:990-1043@008aeaf`). The rule choosing between that and the plain interface is
  not shown, so only the interface form with a primitive variant is written. That form needs an exported marker,
  because `shared.Union*` lives in another package.
- **Inline unions in a method's params.** L names them `…ParamsBodyUnion` or `…ParamsParametersUnion`, with an
  unexported marker on a flattened params struct (`L authrulev2.go:10597-10611@008aeaf`).

**Unconfirmed orders.**
- The `shared` type order (`UnionString`, `UnionBool`, `UnionInt`, `UnionFloat`) keeps K's order and L's. No pin has
  both a bool and a number.
- The markers follow the SDK model's order, with a union model's params form first, as K and L list it
  (`K shared/union.go:7-8`, `L shared/union.go:16-17`).

### The v1 services and client (task 455)

M5 task 455 writes the v1 services and the v1 client, in O's vintage (the v1 vintage reproduced), which L shares:

| Shape | Evidence |
|---|---|
| Service: the doc paragraph, `type XService struct { Options []option.RequestOption }`, and `NewXService(opts...)` returning `(r *XService)` through `r = &XService{}` and `r.Options = opts` | `O agency.go:18-35@f279718`; `L card.go:28-48@008aeaf` (less its sub-services) |
| Method: `opts = slices.Concat(r.Options, opts)`; an empty path argument refused with "missing required <wire name> parameter"; the path relative to the base URL through `fmt.Sprintf`; `requestconfig.ExecuteNewRequest`; `return res, err` | `O agency.go:38-47@f279718`; `L card.go:64-73@008aeaf` |
| A method with body fields takes `body <Prefix><Method>Params` | `L card.go:80@008aeaf` |
| A method with no response prepends an `Accept` header of any type and returns only `err` | `L authrulev2.go:106-116@008aeaf` |
| Result types: a response object model (`*Card`), a list of them (`*[]Message`), a string (`*string`) | `L card.go:64@008aeaf`; `K messagebatch.go:41@4b86a0d`; `K audience.go:38@4b86a0d` |
| `Client` holds `*XService` fields; `NewClient` returns `(r *Client)` through `r = &Client{Options: opts}`; the rest of `client.go` is v2's text | `O client.go:19-108, 115-182@f279718`; `K client.go:17-64@4b86a0d` |
| A bound bearer option sets `authorization` to `Bearer <key>` | `K option/requestoption.go:269-274@4b86a0d` |

*Fix, 2026-11-13 (task 455).* Part 1's "Idiom" row gave `opts = append(r.Options[:], opts...)` with a bare `return`
as the v1 form. That is K's alone (`K audience.go:38-47@4b86a0d`). O and L, the vintage reproduced, merge with
`slices.Concat` and return `res, err` (`O agency.go:39-46`, `L card.go:65-72`), as v2 does. K's form is a vintage
difference and is not written.

**Not written, by evidence.** O documents each method with its operation's description (`O agency.go:37@f279718`);
the SDK model carries no operation description, so no method doc is written. No pin shows another primitive, an enum
or a union as a whole response, so v1 refuses those responses.

**Each side drops what it never carries** (UNCONFIRMED: no pinned spec shows either marker). A response struct leaves
out write-only properties and a params form read-only ones, as F19 marks them; a property or body field Go skips
(`x-stainless-skip`) is left out on both surfaces.

### Related

- [Go output observed (v1)](go-output-observed-v1.md), [part 2](go-output-observed-v1-2.md),
  [part 3](go-output-observed-v1-3.md) and [part 5](go-output-observed-v1-5.md) (the v2 responses).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 454).

<!-- source: 03-stainless-reference/go-output-observed-v1-5.md -->

## Go output observed (v1, part 5): the v2 responses

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md) and [4](go-output-observed-v1-4.md). Part 1 holds the keys H and A, the citation
form and the provenance rule, and they apply unchanged. Every file cited here carries the Stainless banner.
Everything is paraphrased, and nothing from these repositories was executed.

H is the reproduced v2 vintage. A is an older vintage with hand edits, and it is the only admitted v2 pin with
unions and constants. P (openai-go) stays inadmissible, as [part 3](go-output-observed-v1-3.md#p-is-not-admissible-evidence)
records. Its Castiron-bannered `shared/constant/constants.go` was not used, not even as corroboration.

### The v2 responses (task 448)

M5 task 448 writes the v2 response structs, unions, enums and `shared/constant`. Each shape and its pin, read at the
pinned SHA:

| Shape | Citation |
|---|---|
| Field order: required, then optional; `id` leads its group, the rest in wire-name order | H build.go:112-138; ingress.go:84-104 |
| A constant field ordered among the required ones, by wire name | A message.go:3341-3433 (`Role` between `Model` and `StopDetails`) |
| `api:"required"`, else `api:"nullable"`, else no `api` tag | H image.go:82-112 |
| A required field the spec makes nullable keeps `api:"required"` | A's pinned spec (`anthropic-04225437`, the spec A's `.stats.yml` names) lists `stop_reason`, `stop_sequence`, `stop_details` and `container` in `Message`'s `required`, each `anyOf [..., null]` (anthropic-04225437-openapi.yml:11452-11491); A message.go:3341-3407 tags all four `api:"required"` (corrected 2026-11-14, task 448 review M1) |
| A constant field: `constant.<Name>`, `default:"<value>"`, no `api` tag | A message.go:5342, 3387, 3417 |
| An enum field's doc ends `Any of "a", "b".` after a blank comment line | H build.go:114-118; health.go:44 |
| An enum: its type, its description, a `const` block, no `IsKnown` | H image.go:137-146; build.go:233-243 |
| An inline enum follows its model's methods and `ToParam` | H instance.go:428-445 |
| `ToParam` and its doc, through `param.Override` | H ingress.go:139-146 |
| A params form: description, blank line, "The property X is required." | H ingress.go:148, 206; A betamessage.go:1289, 1681-1682 (`BetaCompactionBlockParam`) |
| A params struct's optional group: `param.Opt` fields first, then the rest, each in wire order | H instance.go:449-462 (`HealthCheckParam`), and the same in all 11 H params structs that mix optional `param.Opt` fields with other optional fields (task 448 review, I1) |
| A params struct's required group mixing primitives and models keeps wire order (UNCONFIRMED: H's one such struct, `SetSnapshotScheduleRequestParam`, is in both wire and kind order) | H instance.go:1116-1121 |
| A model field of a params struct: `json:"x,omitzero"`, plus `api:"required"` when required | H ingress.go:216-217; instance.go:459-461 |
| The flattened response union's doc, struct, marker, `AsAny`, `As<V>`, `RawJSON`, `UnmarshalJSON` | A message.go:5377-5497 |
| A response-only union's marker has `impl…Union()` only | A betamessage.go:3953-3959 |
| `As<V>` is named by the discriminator value | A message.go:5466, 5489 (`AsWebSearchResultLocation` for `CitationsWebSearchResultLocation`) |
| An inline union follows its model's methods, in field order | A message.go:8811-8946 |
| `shared/constant/constants.go` ships with no constant | H shared/constant/constants.go:1-32 |
| Each constant: a type with `// Always "<value>"`, a `Default`, a `MarshalJSON` | A shared/constant/constants.go:34-480 |

**Censuses.** Each one reads the pinned cache's root `*.go` files, leaving out `*_test.go`, at the pinned SHA.
- A **flattened response union** is a struct whose doc reads "contains all possible properties and values from"
  and whose variants, the bracketed names in that sentence, are all structs. Its name does not end `ParamUnion`.
- A field is **declared by one variant** when its wire name (the `json` tag) appears in exactly one variant
  struct.
- The **expected order** is each variant struct's fields in declaration order, a wire name kept where it first
  appears.

The results:
- **Union field merge.** 37 of A's 38 flattened response unions declare their fields in first-appearance order over
  the variants' own struct order. The 38th, `ContentBlockUnion`, carries a hand edit ("necessary custom code
  modification", A message.go:1458).
- **"This field is from variant [V]."** In 36 of the 38, the comment marks exactly the fields that one variant
  alone declares. The other two are `ContentBlockUnion` and `BetaIterationsUsageItemUnion` (A betamessage.go:3936).
  Why the second differs is UNCONFIRMED.
- **`api:"required,nullable"`.** It appears 0 times in H and 0 times in A. It is v1's form only.
- **Constant order.** All 135 of A's constants are sorted by value with `_` before every other character. A plain
  value sort fails (`text_editor_code_execution_view_result` comes before `text/plain`), and so does a sort by name.
  Whether the rule is exactly that is UNCONFIRMED.
- **One-line `Default` and `MarshalJSON`.** A writes a function on one line up to 100 characters (`Default`) or 102
  (`MarshalJSON`) unaligned, and splits it from 105 or 106. The cut lies between 102 and 104. Stainlex writes one
  line up to 102. The exact value is UNCONFIRMED.
- **Response-union registration.** Every `apijson.RegisterUnion` in A registers a params union. No response union is
  registered.

### Corrections to part 1

*Correction, 2026-11-14 (task 448).* Part 1's v2 "Responses" bullet on unions cites `A:message.go:2735-2746` for a
`RegisterUnion` with `apijson.Discriminator`. That block registers `ContentBlockParamUnion`, a params union.
Flattened response unions are not registered: they decode as plain structs through `apijson.UnmarshalRoot`.

*Settled, 2026-11-14 (task 448).* Part 1's UNCONFIRMED item 6, H's `shared/constant` against A's: H's file is the
infrastructure alone (`Constant`, `ValueOf`, the private `constant` interface and `marshalString`), with no constant
type. It is byte-identical to A's apart from the module path, A's constants and A's hand-edited
`ModelNonStreamingTokens`.

### What stays refused

Each of these is refused with `Unsupported/NotYetWritten`, owner F23 (M5):
- **An undiscriminated union.** A has 10, with no `AsAny`. The rule that picks its form is not settled.
- **A union with a primitive variant.** A shows primitives only beside model variants, and only P shows unions of
  primitives alone.
- **A union whose variants disagree on a property's type.** The merge rule for it is not shown.
- **A union used in requests.** Its `toParamUnion()` and its params form are task 449's. *Update, 2026-11-16:*
  449 refuses it too ([part 6](go-output-observed-v1-6.md#what-stays-refused)).
- **A union's own description.** It is not written, because no A union doc carries one.
- **A params form with anything but primitives and other params forms.** Its enums, unions and constants are
  task 449's.
  *Update, 2026-11-16 (task 449):* enums, constants, lists and nullable primitives in params are written now;
  request unions stay refused ([part 6](go-output-observed-v1-6.md#what-stays-refused)).
- **A name declared twice in one scope** (task 448 review, I2): one check over every emitted identifier in the
  root package, the constant package and each type's fields and methods. It covers a discriminator value naming
  `AsAny`, a constant named `Constant` or `ValueOf`, a params form named like a declared model, two inline names
  that coincide, and a declared union named like a declared object. How Stainless names a clash apart is
  UNCONFIRMED, so each is refused, never renamed.
- **A non-string, nullable or nominal constant, and one whose value has no Go name** (digit-leading, ON-50).
- **Arrays of enums, and arrays of inline unions.** The doc form and the singular name are not shown.
  *Update, 2026-12-06 (457-E):* v1 shows both for a list of inline string enums, and v1 writes it now. The type is
  `[]<Owner><Singular>`, the item named after the field's singular, in a query (`EventTypes
  param.Field[[]EventListParamsEventType]` tagged `query:"event_types"`, L event.go:776@008aeaf) and in a JSON body
  (`[]EventSubscriptionNewParamsEventType`, L eventsubscription.go:236@008aeaf). A census of the v1 pins finds 22
  such params fields (L 11, K 11, O none), all named this way; `status` keeps its form (`MessageListParamsStatus`, K message.go:1389,
  1454@4b86a0d), and a params form names it under the model (`ScheduleRepeatRuleDay`, K schedule.go:247@4b86a0d).
  The response side names it the same way (`StatusReasons []AccountHolderStatusReason`, L accountholder.go:287@008aeaf)
  but stays refused. The field keeps its own description. The enum takes the items' description (L event.go:775,
  794-922@008aeaf) or has none (K message.go:1388, 1454@4b86a0d). The SDK model carries no items' description, so
  stainlex writes the enum undocumented, which differs from L's documented items. A query list is sent in the query
  settings' array format (L event.go:786-792@008aeaf). Still refused: a list of nullable enums (no pin), and a field
  whose list item takes the name of another inline enum of its struct (`kind` beside `kinds`). On v2, such a list
  stays `[]string` (part 6).
  *Fix round 1, 2026-12-06 (457-E):* a model used on both sides with a request-only (`writeOnly`) inline enum, or list
  of them, is refused (`property <name>: an inline enum only its params form declares`, owner F23). Its `<Model>Param`
  named an enum only the response struct declares, and the response struct leaves the property out, so `go vet`
  failed (`undefined`). No v1 pin shows a request-only property on a model of both sides: every `<Model>Param` of L,
  K and O was compared with its response struct, and none has a field the response lacks.
  *Open item (owner F7, sdk-model):* the shared singular rule gives `statuses` → `statuse`, while L writes
  `RuleFeaturePaymentVelocityFeatureFiltersIncludeStatus` (L authrulev2.go:6888@008aeaf). The rule is shared with
  TypeScript and Python, so it is not changed here.
- **An enum or union as a whole method response.**

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md) and [4](go-output-observed-v1-4.md).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 448).

<!-- source: 03-stainless-reference/go-output-observed-v1-6.md -->

## Go output observed (v1, part 6): the v2 params

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md) and [5](go-output-observed-v1-5.md). Part 1 holds
the keys H and A, the citation form and the provenance rule, and they apply unchanged. Every file cited here carries
the Stainless banner. Everything is paraphrased, and nothing from these repositories was executed.

H (hypeman-go `8dd4897`) is the reproduced v2 vintage. A (anthropic-sdk-go `80df704`) is an older vintage with hand
edits; it is cited only where H shows nothing. P (openai-go) stays inadmissible (D103).

### The v2 params (task 449)

M5 task 449 writes the v2 params structs. Each shape and its pin, read at the pinned SHA:

| Shape | Citation |
|---|---|
| Required primitive bare, optional `param.Opt[T]` with `,omitzero` | H volume.go:151-161 |
| A nullable primitive is `param.Opt[T]`, which `param.Null[T]()` sets to null; no `api:"nullable"` tag | A's spec, `Metadata.user_id` is `anyOf [string, null]` (anthropic-04225437-openapi.yml:11763-11766); A message.go:4021 |
| A required nullable primitive is `param.Opt[T]` with `,omitzero` and `api:"required"` | A's spec, `RequestCharLocationCitation.document_title` is required and `anyOf [string, null]` (anthropic-04225437-openapi.yml:12053-12075); A betamessage.go:606 |
| `,omitzero` on every field but a bare primitive and a constant, required or not | H census below; H instancesnapshot.go:70, build.go:247, ingress.go:291 |
| A declared enum is its type; an inline enum of a method's params is `<Params><Field>`, declared after the struct's methods in field order | H instancesnapshot.go:70, 90-136; instance.go:1460, 1571 |
| A params form of a model responses use too reuses the response's inline enum, `<Model><Field>` | H instance.go:438, 466 |
| An enum field's doc ends `Any of "a", "b".` | H instance.go:463-466 |
| A constant: `constant.<Name>`, `json:"x" default:"<value>"`, no `api` tag, documented "This field can be elided, and will marshal its zero value as …" | A message.go:6613-6614 |
| A described constant: its description, a bare `//`, then the elidable line | A message.go:6504-6509 (`ToolBash20250124Param.Name`) |
| A list of primitives or params forms: `[]T` with `,omitzero` | H instance.go:1439, 1472; ingress.go:291 |
| Query fields: `query:"x[,omitzero]"`, then `api:"required"`, then `json:"-"` | H volume.go:187-191; instance.go:1811, 1830 |
| `URLQuery()` returns `(url.Values, error)` through `apiquery.MarshalWithSettings` with the SDK's query settings | H volume.go:177-182 |
| A query-only struct has no `MarshalJSON` | H volume.go:171-183 |
| An optional nullable query or multipart primitive is `param.Opt[T]` with `,omitzero` | A betaskill.go:293 (multipart), 333, 340; betaskillversion.go:348 (query) |
| A required nullable query or multipart primitive is `param.Opt[T]` too: UNCONFIRMED, A has none | none |
| A multipart file: `io.Reader`, `json:"x,omitzero" api:"required" format:"binary"` | H build.go:247 |
| `MarshalMultipart()` through `apiform.MarshalRoot` and `apiform.WriteExtras`; no `MarshalJSON` | H build.go:245-295 |
| A method's params argument is `query` with only query fields, else `body` | H volume.go:46, 54 |

**Censuses.** Each reads the pinned cache's root `*.go` files, leaving out `*_test.go`, over the fields of every struct
named `…Param` or `…Params`.
- **`,omitzero` on required fields.** All 30 of H's `api:"required"` params fields that are not path fields: the 22
  bare primitives have no `,omitzero`, and the 8 others (enums, params forms, lists and an `io.Reader`) have it.
- **A required `param.Opt` leads its run.** In all 10 of A's params structs whose required fields mix a `param.Opt`
  with other kinds, the `param.Opt` comes first (`DocumentTitle` before `CitedText`, A betamessage.go:606-610). H
  has no required `param.Opt`.
- **Constants come last.** In all 123 of A's params structs with a constant field, the constants follow every other
  field, in wire order (`PlainTextSourceParam`, A message.go:4120-4126). `ToolInputSchemaParam`'s trailing
  `ExtraFields` is its additional properties, not a field.
- **Elided-constant comments.** 160 of A's 195 "This field can be elided" comments stand alone; the other 35 follow
  the field's description and a bare `//` (A message.go:6504-6509). *Corrected 2026-11-16 (task 449 review, Q1):*
  the first version of this page said all 195 stand alone.
- **Argument names.** All 26 of H's methods with a params argument and no path field in it name it `query` when the
  struct has only query fields and `body` otherwise. A names it `params` for query plus header fields and
  `query` for header fields alone (A model.go:47, 65); headers stay refused, so stainlex writes only H's two names.
- **No query list.** No H or A query field is a list or a struct: H's are primitives, enums and maps, A's
  primitives.
- **No body beside a query.** No H or A params struct holds both `json:"x"` and `query:"x"` fields. H's one
  multipart-and-query struct, `VolumeNewFromArchiveParams`, is a raw body's (H volume.go:76, 185-221).
- **Headers.** Every header field in A is `Betas []AnthropicBeta`, the method adding `option.WithHeaderAdd` per
  element (A model.go:47-50, 298-307). H has none.

### The v2 services: headers and member clashes (task 450, dated 2026-11-21)

M5 task 450 writes header params, as a list of a declared open enum (task 450-E), refuses lists of declared closed enums, and checks the members of `Client` and each service for
clashes. Read at the pinned SHAs:

| Shape | Citation |
|---|---|
| Header field `[]<OpenEnum>` (A's `Betas`), tagged `header:"x,omitzero" json:"-"`, optional, last in its struct (26 of 26 A structs, one header each, none with a constant) | A betafile.go:205-219, 229-233 |
| `for _, v := range <arg>.<Field> { opts = append(opts, option.WithHeaderAdd("x", fmt.Sprintf("%v", v))) }` before `slices.Concat` | A betamessage.go:55-58 |
| Header beside body or query fields: argument `params`, sent | A betamessage.go:54, betafile.go:48, 122 |
| Header alone: argument `query` on GET, `body` on DELETE and POST, `nil` sent, no encoding method | A betafile.go:74-85, 90-101, betamessagebatch.go:153 |
| List of an inline enum: `[]string` with an `Any of` doc line (the items' schema is a component no config declares) | A message.go:1039-1040; spec 3356-3361, 3416-3420 |
| `Client` methods `Execute`, `Get`, `Post`, `Put`, `Patch`, `Delete` beside its `Options` and resource fields | runtime/common/client.go:49-83; H client.go:19-20 |
| A service's `Options` field beside its methods | H health.go:23 |

- **The element of A's header list is an open enum.** `type AnthropicBeta = string` (A beta.go:41) over
  `anyOf [string, enum]` (spec 15163-15166), which the SDK model types as a union. *Dated 2026-11-21 (task 450 fix
  round 1, reversing the 2026-11-16 ruling):* a list of a declared closed enum, `[]<Enum>`, is **refused**, in a header
  and in a JSON body: no pin in A@80df704 or H@8dd4897 shows one (the census found 0 of 116 closed enums as list
  elements), and A's one declared-enum list is this open-enum alias.
- **Open enums (task 450-E, dated 2026-11-22).** A declared `anyOf [string, enum]` or `anyOf [string, const...]` is
  written in A's form, an alias, then its constants: `type AnthropicBeta = string`, a blank line, and a `const (`
  block of `AnthropicBeta<Value> AnthropicBeta = "<value>"` rows (A beta.go:41-62, message.go:4036-4055). Read at A@80df704.
  The form is A's; the constant *names* come from the enum-constant rule (task 442), which task 450-N (dated 2026-11-22)
  checked against every enum constant of A and H in the cache: 380 of 384 are written as pinned, and the other 4 are
  the digit-leading `TTL5m` and `TTL1h` rows, refused on v2 (the form inserts the property name, UNCONFIRMED).
  Before 450-N two A names differed (`ModelClaude3Haiku20240307` for A's `ModelClaude_3_Haiku_20240307`,
  message.go:4058; `AnthropicBetaPdfs2024_09_25` for A's `AnthropicBetaPDFs2024_09_25`, beta.go:48).
  - **The v2 enum-value rule 450-N pins** (census `packages/targets/go/test/go-enum-constant-census.json`). Upper-case
    words in a value: `jpeg`, `png`, `gif`, `https`, `ttl`; fixed mixed case: `pdfs` is `PDFs`, `webp` is `WebP`; each
    seen on v2 only and UNCONFIRMED beyond these words (lithic-go, v1, writes `Ttl`). A digit-only segment standing alone
    between words is set off by `_` (`claude-3-haiku-20240307` gives `Claude_3_Haiku_20240307`) while a run of them is not
    (`opus-4-6` gives `Opus4_6`); a lone trailing one is set off only after an earlier set-off one
    (`tool_search_tool_regex_20251119` gives `Regex20251119`, A message.go:7070). The set-off rule rests on that one
    A constant and is UNCONFIRMED as a rule; v1 shows none of it (`GreaterThan30Days`, `Bulk2Day`).
  - **No `// Any of` line**, on the alias or on a constant. A has none.
  - **Doc comment.** The model's description heads the alias (`Model`, message.go:4033-4035; `AnthropicBeta` has none). A
    constant's description is not written (the spec describes each `Model` constant, 15498-15566; message.go:4038-4053 has no comment on any). A
    deprecated constant is preceded by `// Deprecated: <message>`, wrapped like any comment, and starts its own run of
    aligned rows (message.go:4054-4056).
  - **Refused** (no pin): a `oneOf`, a nominal, nullable, non-string or formatted variant, a union with two string
    variants or an enum and constants together, a deprecated member of an *enum* variant (A's only deprecation is on a
    `const`; UNCONFIRMED for an enum member), and a bare `deprecated: true` with no message.
    A `$shared` open enum is refused too (task 450-N fix round 1, dated 2026-11-22): both of A's open enums are root
    models, and neither A nor H has one in `shared/` or `aliases.go`.
  - **As a list element.** `[]<OpenEnum>` is written as a header (`Betas []AnthropicBeta`, A betafile.go:217): optional,
    last in its struct, and the plumbing in the table above applies. In a JSON body it is **refused**: all 26 `[]AnthropicBeta`
    in A's Go are headers, and the spec's 39 `AnthropicBeta` array uses sit under its 39 `anthropic-beta` header parameters.
  - **As a field** (dated 2026-11-22, task 450-E follow-up), written as A writes it: the alias as the type, the model's
    description as the doc, no `Any of` line, no `param.Opt`. A response field is `` Model Model `json:"model" api:"required"` ``
    (A message.go:3383, completion.go:94); a params field is `` Model Model `json:"model,omitzero" api:"required"` ``
    (A message.go:9171, 9427, messagebatch.go:616). All 10 field uses in A are required. An optional or nullable field,
    and one in the query string or a multipart body, has no pin and stays refused.
- **Query beside a header** appears only on A's paginated `List` methods; that pagination leaves the argument name
  `params` (A:betafile.go:48@80df704). *Dated 2026-11-22 (task 452):* confirmed; A's paged `List` with a header and query fields takes `params`.

### What stays refused

Each of these is refused with `Unsupported/NotYetWritten`, owner F23 (M5):
- **`Of*` request unions.** H has none; A has 50 (structs embedding `paramUnion`), 40 with getters. *Corrected
  2026-11-16 (task 449 review, Q3):* the first version of this page said `ToolChoiceUnionParam` has no
  constructor; it has `ToolChoiceParamOfTool` (A message.go:6523). The reviewer's census over the 50:
  - **Constructors** follow no rule a variant's shape gives: two variants of identical shape get one
    (`CodeExecutionToolResultBlockParamContentOfRequestCodeExecutionToolResultError`, A message.go:1220) and none
    (`BashCodeExecutionToolResultBlockParamContentUnion`, A message.go:348), and some names are set by config
    (`NewTextBlock`, `NewToolUseBlock`).
  - **Getter order.** Unique properties first, then shared ones by variant count, fits 13 of 40; by first
    appearance in spec order, 12 of 40. No rule was found.
  - **Unions without getters** name an array variant irregularly (`OfTextBlockArray`,
    `OfBetaMCPToolResultBlockContent`).

  So a union in a request stays refused.
- **Header parameters.** A's only header is a list of one declared open enum, so a scalar header has no pin; the
  method's `WithHeaderAdd` loop is task 450's. *Dated 2026-11-22 (task 450-E):* an optional list of a declared open
  enum is written (above); every other header is refused, and so is a list of a closed declared enum and a list of an
  open enum in a JSON body.
- **A query parameter beside a body**, a query list or struct, and a query constant the SDK fills in.
- **A nullable model, enum or list.** Only a doc comment names `param.NullStruct`.
- **A list of enums or of nullable items**, inline objects, maps, and formats other than a multipart file's
  `binary`. *Dated 2026-11-21 (task 450):* a JSON body list of an inline string enum is written
  (above); a list of a declared closed enum is refused (fix round 1, above), and a list of enums stays refused in the
  query string and a multipart body. *Dated 2026-12-04 (task 636):* v2 params now write maps (JSON body and query
  string) and the formats `int64`, `double` and a required JSON `byte` string; `time.Time` params, other tagged formats
  and inline objects stay refused ([part 11](go-output-observed-v1-11.md)).
  *Dated 2026-12-06 (457-E):* v1 writes a list of inline enums in the query string and a JSON body as
  `[]<Owner><Singular>` ([part 5](go-output-observed-v1-5.md#what-stays-refused)); v2 is unchanged.
- **An optional constant** (no pin shows one), and an optional single file (no pin; A's optional list of files,
  `Files []io.Reader`, A betaskill.go:298, is not written yet).
- **In a multipart body**, anything but primitives and a required file.
- **An inline enum of a request-only model's params form.** No v2 pin shows one.
- **A soft-required or `x-stainless-useDefault` parameter**, and a non-positional path parameter.
- **A name declared twice**, now including each params struct's `URLQuery` or `MarshalMultipart`, its inline enums,
  and the `ExtraFields`, `Overrides` and `SetExtraFields` that `paramObj` promotes; and, in each method's body, a
  path argument named like the params argument (`body`, `query`), the receiver, `ctx`, `opts`, `res`, `err`, `path`
  or a package the body calls (task 449 review, Q2). *Dated 2026-11-21 (task 450):* also a resource named like a
  member of `Client` (`get`, `options`, `execute`, `post`, `put`, `patch`, `delete`), and a method named `options`,
  which clashes with its service's `Options` field.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md) and [5](go-output-observed-v1-5.md).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (tasks 449 and 450).

<!-- source: 03-stainless-reference/go-output-observed-v1-7.md -->

## Go output observed (v1, part 7): the v2 client and `shared`

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md), [5](go-output-observed-v1-5.md) and
[6](go-output-observed-v1-6.md). Part 1 holds the keys H and A, the citation form and the provenance rule, and they
apply unchanged. L is lithic-go `008aeaf`, an older vintage whose `client.go` and `option/requestoption.go` are the
same template as H's; it is cited where H shows a single case. Everything is paraphrased, and nothing from these
repositories was executed.

### The client (task 451)

The client and option code is one writer for both surfaces, so the environment-variable order, one function per
environment and the option wrappers below change **v1 and v2** output alike (L, a v1 vintage, is the pin for the
three). `shared/shared.go` is v2 only.

The client files were first written in the walking skeleton (task 326) and on v1 (task 455). Task 451 closes the
rest of the v2 client. Each rule and its pin:

| Shape | Citation |
|---|---|
| `Client` holds `Options` then one service field per resource, by value on v2; `NewClient` prepends `DefaultClientOptions()` to the caller's options and passes them to each service | H client.go:19-73 |
| `DefaultClientOptions` starts with `WithHTTPClient(defaultHTTPClient())` and the first environment, then reads `<PREFIX>_BASE_URL`, each option's variable in config order, then `<PREFIX>_CUSTOM_HEADERS` | H client.go:34-52; L client.go:63-80 |
| The doc comments of `DefaultClientOptions` and `NewClient` list each option's variable, then `<PREFIX>_BASE_URL` last: **not alphabetical** (`LITHIC_API_KEY, LITHIC_WEBHOOK_SECRET, LITHIC_BASE_URL`) | L client.go:59-61, 84-86 |
| One `WithEnvironment<Name>` per environment, each a comment and a `requestconfig.WithDefaultBaseURL` call with the URL's trailing slash; the first is the default `DefaultClientOptions` selects | H option/requestoption.go:262-266; L option/requestoption.go:262-274; L client.go:63 |
| A bearer option stores its value and sets the lowercase `authorization` header from `Bearer %s` | H option/requestoption.go:270-275; A option/requestoption.go:279-285 |
| An option with no security scheme only stores its value, as a `requestconfig.PreRequestOptionFunc` | L option/requestoption.go:284-291 |
| `shared/shared.go`: `package shared`, the `param.APIUnion` and `param.APIObject` private aliases, then each shared model as a response struct, its inline enums, and its params form | H shared/shared.go:1-86 |
| A root file refers to a shared model as `shared.<Name>` (and `shared.<Name>Param` in a params struct) | H instance.go:1138, 1172, 1287; H instancesnapshot.go:76; H snapshot.go:108 |
| `aliases.go` aliases each exported shared type, and each enum constant after its type as `// Equals "<value>"` | H aliases.go:19-35; A aliases.go:17-80 |
| An alias's comment is the type's description, `//`, then `This is an alias to an internal type.`; the generated "The property X is required" sentence of a params struct is left out | H aliases.go:22-26, 34-35 against H shared/shared.go:65 |
| The shared types follow in name order | A shared/shared.go:20-332 |

#### Corrections and decisions

- **The environment-variable list was sorted** (task 326's `.sort()`), which put `BASE_URL` between a key and a
  secret. L's two comments end with `BASE_URL`, so the list is the options in config order, then `BASE_URL`. A and H
  have one or two options each and cannot tell this apart. Whether the options follow config order or sorted order is
  **UNCONFIRMED**: A's, L's and H's options are in both orders.
- **Every environment is written**, where the skeleton wrote the first only and warned of the rest. *Fix round 1:* an
  environment whose URL holds a `{variable}` is **not written** and is warned of (`environment <name> server
  variable`), as its option is (`option <name> server variable`): no pin shows how the variable is filled, and a
  function with the literal braces would send requests to a broken URL. A first environment with a variable is still
  refused as a shape (`a client without a fixed first environment`).
- **An option with no scheme is a `PreRequestOptionFunc`.** The *cause* of the wrapper is **UNCONFIRMED**. One
  reading is that the option has no security scheme (L's `webhook_secret`; lithic-python's `auth_headers` sends only
  `api_key`, lithic-python `_client.py:450-452`). The other is that the option is read outside a request: L reads its
  options through `PreRequestOptions` (L webhook.go:51), and O's `WithAPIKey`, a query-key scheme, is also a
  `PreRequestOptionFunc` (O option/requestoption.go:268-280). Task 458 must not build on the first reading alone. The
  skeleton wrote a plain `RequestOptionFunc` returning nil, for which no pin exists.
- **A credential of any other scheme kind** (an API key in a header, basic, digest, OAuth) stores its value and sends
  nothing, and warns (`credential of the <kind> scheme (task 458)`) (*dated 2026-11-22, task 458: written or refused, see [part 8](go-output-observed-v1-8.md)*). A's `WithAPIKey` sends `X-Api-Key`
  (A option/requestoption.go:271-277) and L's sends `Authorization` (L option/requestoption.go:276-282), but neither
  spec's scheme is pinned (A's has no `securitySchemes` in the cached spec), so how the header is cased is
  **UNCONFIRMED** and left to task 458.
- **`shared/shared.go` is written only when a `$shared` model is.** No pin shows an empty one. Its shared types are
  in Go-name order in A (the Go name is the model's name verbatim); that the cause is the name and not the spec's
  order is **UNCONFIRMED**, because A's cached spec lists `components.schemas` alphabetically too
  (anthropic-04225437-openapi.yml), so A cannot tell the two apart. An object's description
  kept in its alias is **UNCONFIRMED**: no pinned shared object has one, and the one pinned alias with a description
  is an enum.
- **v1 stays as it was.** K's `shared.go` and `shared/union.go` are the v1 shapes; a `$shared` model on v1 is still
  refused.

### What stays refused

- **A `$shared` model that uses a model of a resource.** Package `shared` cannot import the root package, where the
  resource's models are written. The refusal names the model (`uses the model <name>, which is not shared`).
- **A union outside `shared` that has a `$shared` model as a variant** (declared, or a property's inline union).
  The union writes a marker method on each variant, and Go cannot define a method on a type of another package, so the
  output would not build. No pin shows the shape (`union variant <name> is a shared model`). *Fix round 1.*
- **A `$shared` model on v1.**
- **An environment URL with a server variable, and a server-variable option**, as before.

### How the aliases and the import are found

`aliases.go` takes its aliases from the declarations `shared/shared.go` holds, and a root file finds its `shared`
import by looking for a `shared.` reference outside comments and strings. Both read the rendered Go. Taking them from
model data instead needs the type, enum-constant and comment text of every model kind (struct, inline enums and
unions, params form), which only the writers produce, so it would copy them. It was not done in fix round 1; both
bind to today's formatting and are covered by the shared snapshot.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md), [5](go-output-observed-v1-5.md) and
  [6](go-output-observed-v1-6.md).
- [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 451).

<!-- source: 03-stainless-reference/go-output-observed-v1-8.md -->

## Go output observed (v1, part 8): authentication, OAuth and idempotency

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
[3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md), [5](go-output-observed-v1-5.md),
[6](go-output-observed-v1-6.md) and [7](go-output-observed-v1-7.md). The keys H, A and L, the citation form and the
provenance rule of part 1 apply. O is OneBusAway go-sdk `f279718`, a v1 SDK. Everything is paraphrased, and nothing
from these repositories was executed.

Task 458 writes the credential options that task 451 left as "stores its value and sends nothing". The writer sends
**every supplied credential on every request** (F11 contract 4), so per-endpoint security stays refused.

### What the pins show

| Shape | Citation |
|---|---|
| A bearer option stores a `string` and sets the lowercase `authorization` header from `Bearer %s` | H option/requestoption.go:270-275; A option/requestoption.go:279-285 |
| An API key in a header stores a `string` and sets the header with the value alone, a `RequestOptionFunc`: `Authorization` in L, `X-Api-Key` in A | L option/requestoption.go:276-282; A option/requestoption.go:271-277 |
| An API key in the query is a `PreRequestOptionFunc` that refuses an empty value, stores a `*string`, returns when the request does not exist yet, and sets the query parameter with `WithQuery` | O option/requestoption.go:269-281 |
| The `RequestConfig` field of that key is a `*string`; every other option's is a `string` | O internal/requestconfig/requestconfig.go:225; A, H, L requestconfig.go:221-226 |
| The retry loop reuses one request, so a header set while the options are applied is sent by every attempt | H internal/requestconfig/requestconfig.go:430-444 |
| No pinned Go SDK declares an idempotency key made by the client: L's `Idempotency-Key` is a header **parameter** of two methods | L card.go:54-55, 1324; L financialaccount.go:58-59, 604 |
| Neither H nor A nor L nor O has an OAuth2 or a basic option | grep of the five caches, 2026-11-22 |

### What is written, and its basis

- **Bearer, and an OAuth2 scheme with no client-credentials `tokenUrl`:** the pinned shape (`<keyword> %s`; the keyword
  is `x-stainless-auth`'s `scheme_keyword`).
- **API key in a header:** the pinned shape, with the header named as the scheme's `name`, verbatim. That the header
  is spelled as the scheme spells it is **UNCONFIRMED**: neither A's nor L's pinned spec declares the scheme (A's cached
  spec has no `securitySchemes`), so `Authorization` and `X-Api-Key` cannot be traced to a `name`.
- **API key in the query:** O's shape, with the name of the parameter. It is a v1 pin; the same shape on v2 is
  **UNCONFIRMED**. Whether the pointer, the empty-value check and the `PreRequestOptionFunc` come from the query
  placement or from the option being read outside a request is **UNCONFIRMED** (part 7 names both readings).
- **Basic** (F11 contract 3): `*string` username and password options; whichever is applied second sends the header.
  The default word is written by `http.Request.SetBasicAuth`; another `scheme_keyword` replaces `Basic` in what it
  writes; `disable_base64` sends `<keyword> username:password`. No Go pin: **UNCONFIRMED**, written to the contract.
  The pointers (O's `*string` pattern) let an empty password be a value.
- **OAuth2 client credentials** (F11 contract 6): **UNCONFIRMED**, no Go pin, written to the contract.
  - The client id's option stores the id. The client secret's option stores the secret and adds a middleware
    (`option.WithMiddleware`) and owns a token manager. Options applied more than once for one call (a variable
    read from the environment, an explicit option, a per-call option) add a middleware each, but the outermost one
    serves the call and the others pass it on, so a client has one token cache and one token request however often
    the option is applied.
  - The token is fetched on the first request that needs it, shared by concurrent callers (one fetch), kept per
    credential pair and scope set, and replaced 30 s before `expires_in`. `expires_in` counts only as a JSON number;
    any other value (or none) keeps the token until the server rejects it.
  - The token request is a form `POST` of `grant_type=client_credentials` and the root list's scopes (sorted, joined
    by spaces), with HTTP Basic over the form-encoded id and secret (RFC 6749 §2.3.1). It goes through
    `requestconfig.ExecuteNewRequest` with the call's HTTP client, retry count and timeout, so the retry policy of F12
    applies, it carries the idempotency key like any other POST (F12 contract 9), and a failure is the normal
    `*apierror.Error`. It carries none of the client's other credentials, headers or user middleware
    (**UNCONFIRMED**). The token request and the call share one per-attempt timeout, because the fetch runs under the
    attempt's context.
  - A failed token request ends the call: it has had its own retries, so the call does not retry it again (the
    request's retry count is set to 0). A 503-forever endpoint gets 3 token requests at the default retry count, a
    400 gets 1.
  - A 401 to a call that sent a token discards that token and sends the call again, once, with a fresh one; a second
    401 is the normal error, and so is a 401 for which no fresh token can be had. A call whose body cannot be read
    again is not sent again.
  - A client id or secret that is unset or empty sends nothing.
  - A `tokenUrl` that is relative is resolved against the base URL (UNCONFIRMED, as in the SDK model).
- **Idempotency** (F12 contract 7): **UNCONFIRMED**, no pin shows a client-made key in Go. Every request other than a
  `GET` that does not carry the header gets `stainless-go-retry-<uuid4>`, a UUID v4 from `crypto/rand`, set where the
  request is built (`NewRequestConfig`), so the key is made once per call, every attempt clones the request, and the
  OAuth token request gets one too. A key the caller sets with `option.WithHeader` replaces it. The `go` in the prefix
  is the runtime's own language token (H internal/requestconfig/requestconfig.go:71), the prefix is UNCONFIRMED (F12).
  No public name is added: the generator is private to `internal/requestconfig`.
- **Where it is written:** the option functions are in `option/requestoption.go`; the OAuth manager is the generated
  `option/oauth.go` and the key's generator is `internal/requestconfig/idempotency.go`, called from the
  `request-defaults` slot of `requestconfig.go`, each file only when the SDK needs it. Both are listed in the runtime
  provenance under the contract clause.

### What stays refused

- **A digest scheme** and **an API key in a cookie**: no pin, no contract rule beyond TypeScript's.
- **`scheme_keyword` on an API key** and **`disable_base64` beside anything but basic**: the writer would drop the key.
- **Two schemes that write the same header (compared case-insensitively) or query parameter**, because the later would
  replace the earlier (F11 contract 4). Bearer, basic and an OAuth2 token all write `authorization`. TypeScript
  refuses the same pair under a non-per-endpoint edition.
- **A scheme that two options of one role supply.** TypeScript sends the first bound option and Go the last applied,
  which depends on the order and on the environment, and no pin shows either.
- **Operations whose credentials no option supplies**: an operation that needs authentication and has no alternative
  whose schemes are all supplied (TypeScript's `missingCredentialOption`).
- **Per-endpoint security**, as before. (Lifted by task 458-P; see the note below.)

### Note 2026-11-22: per-endpoint security and final token failures (task 458-P)

No pinned Go SDK (H, A, L, O, K) has per-endpoint security, so nothing here is observed: it follows
[F11](../02-spec/f11-authentication.md) contract 5 and the TypeScript and Python writers, and it is UNCONFIRMED. The
public surface does not change. Every new name is in `internal/requestconfig`, which Go's `internal/` rule keeps out of
reach of SDK users.

- **The method.** Under per-endpoint security a method writes one more line after `opts = slices.Concat(r.Options,
  opts)`: `opts = append(opts, requestconfig.WithSecurity(<alternatives>))`. Each alternative is a
  `requestconfig.SecurityAlternative{"<Scheme>": <scopes or nil>}`, and an operation with no effective security sends
  `{}`. The line departs from H's method body.
- **The selection** (`internal/requestconfig/security.go`, written only under per-endpoint security). `WithSecurity` is
  the last option, so every credential option has been applied when it runs: the client's, the environment's and the
  call's. It picks the first alternative whose options are all set: a `string` that is not empty, a `*string` that is
  not nil, and both of an OAuth2 pair. For every set scheme the alternative does not name, it then removes from that
  scheme's header or query parameter only the value the scheme's option sent. Each `securitySchemes` row carries that
  value, written from the same formula as the option's body, so the pinned option bodies stay byte-for-byte. A declared
  parameter or a caller's `option.WithHeader` of the same name is still sent, as TypeScript (`client-base.ts:919-936`)
  and Python (`_base_client.py:387-392, 609-617`) send it: they never add an unselected scheme, and remove nothing
  (fix round 1, review B1). With no alternative set, the call fails before any
  request with a plain `error`, `no credentials for this request: set option.WithX, or option.WithY and
  option.WithZ`; the wording is UNCONFIRMED. A request that gives no alternatives, such as `client.Get` or the token
  request, sends what it did before.
- **OAuth2.** The token middleware sends a token only when the selection names the scheme, and asks for that
  alternative's scopes. Without a selection it asks for the root list's scopes. The selected alternative is a
  `RequestConfig` field, and `Clone` keeps it for the next page.
- **A same-name query parameter while the query key is set (UNCONFIRMED).** The pinned query-key body sets its
  parameter with `WithQuery`, which replaces a declared query parameter of that name before `WithSecurity` runs. On an
  operation that does not select the scheme, the declared value is then lost. While the key is unset, the parameter is
  sent.
- **Still refused.** Two schemes that write one header or query parameter stay refused under every edition. Both
  pinned bodies `Set` the one header, so the earlier option's value is gone before the selection runs. TypeScript lifted
  this under per-endpoint security.
- **A failed token request** (review N1). The middleware returns `requestconfig.FinalError`
  (`internal/requestconfig/finalerror.go`, written with `option/oauth.go`). `send` returns the wrapped error unchanged,
  without retrying, through the `retry-decision` slot of `requestconfig.go`. It matches with `errors.As`, so a user
  middleware that wraps the error does not defeat it, and the `retry-imports` slot adds `errors`. Without a token
  manager both slots hold H's own lines, so the file does not change. This replaces zeroing the call's `MaxRetries`, which did not reach a later
  auto-paging page.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md),
  [3](go-output-observed-v1-3.md), [4](go-output-observed-v1-4.md), [5](go-output-observed-v1-5.md),
  [6](go-output-observed-v1-6.md) and [7](go-output-observed-v1-7.md).
- [F11](../02-spec/f11-authentication.md), [F12](../02-spec/f12-retries-timeouts-idempotency.md),
  [F23](../02-spec/f23-go.md) and the [M5 Go plan](../07-implementation/phase-2/m5-go-plan-v1.md) (task 458).

<!-- source: 03-stainless-reference/go-output-observed-v1-9.md -->

## Go output observed (v1, part 9): raw content, query params and `escape_html_in_json`

This page continues [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
[8](go-output-observed-v1-8.md). The keys H, A, L and O, the citation form and the provenance rule of part 1 apply.
Everything is paraphrased, and nothing from these repositories was executed.

Task 457 writes uploads, query and path shapes where a pin shows them, and refuses the rest.

### What the pins show

| Shape | Citation |
|---|---|
| A binary response is returned as `(res *http.Response, err error)`, with `Accept: application/binary` prepended after the options merge. The spec's media type is `application/octet-stream` | A betafile.go:90-101; anthropic-04225437-openapi.yml:965 |
| A raw body is a positional `body io.Reader`, sent with `option.WithRequestBody("<media type>", body)` prepended after the merge. The spec's media type is `application/gzip` | H volume.go:76-82; hypeman-ebac6953-openapi.yml:3656-3662 |
| A v1 query params struct holds `param.Field[T]` fields tagged `query:"x"` (plus `api:"required"` and `format`), and its `URLQuery()` returns `url.Values` with no error and the SDK's query settings. The method takes it as `query` | O arrivalanddeparture.go:42-49, 756-789 |
| v1 query field types: `time.Time` (`date-time`), an inline enum, a declared enum, `[]string`, a list of an inline enum | O arrivalanddeparture.go:779; L accountactivity.go:1572; L authrulev2.go:10516; L externalbankaccount.go:1623; L event.go:776 |
| The fallback JSON encoder of `requestconfig` escapes HTML (`SetEscapeHTML(true)`) | O internal/requestconfig/requestconfig.go:144 |
| v2's `apiquery` panics when it builds the `indices` array format's encoder | H internal/apiquery/encoder.go:305-306 |
| No v1 pin returns `*http.Response`, takes a raw body or declares `MarshalMultipart`. L's `UploadEvidence` is hand-written | grep of the K, O and L caches, 2026-11-22; L dispute.go:187 |
| No v1 pin has a struct-typed query field; no v2 pin (H, A) has a query list, struct or `date-time` | grep of the five caches, 2026-11-22 |

### What is written, and its basis

- **v2 binary and text responses:** `*http.Response`, the caller closes the body. Bytes send A's
  `application/binary`. A text response is written the same way, with the spec's response media type as its
  `Accept`: **UNCONFIRMED**, no pin has one.
- **v2 raw bodies:** a required binary or `text/*` body, on a method whose only other arguments are path arguments,
  is `body io.Reader` with `WithRequestBody(<spec media type>, body)`. H's one instance also takes query params,
  so the form without params is H's less the params: **UNCONFIRMED**. A text body as an `io.Reader` (not a
  `string`) is **UNCONFIRMED**; `WithRequestBody` takes only a reader or bytes.
- **v1 query params:** the O/L shape above, with comma and brackets when `query_settings` sets none (design §3.0.3)
  and the configured formats otherwise.
- **`escape_html_in_json`:** the fallback encoder's `SetEscapeHTML(<value>)`, `true` by default. Params with an
  encoding of their own (every v2 params struct, every v1 JSON params struct) never reach that encoder, so whether
  `false` also changes what `apijson` or `param` writes is **UNCONFIRMED**.
- **The query default and `fmt.Sprintf` paths** were already written (tasks 449, 450 and 455); task 457 adds tests on
  the `serialisation` and `serialisation-repeat-dots` fixtures.

### What stays refused

- **On v1:** binary and text responses, raw bodies and multipart bodies (no v1 pin); a query object, a nullable
  query field, a query field the SDK sends a default for, a soft-required one, and a query beside a JSON body.
- **On v2:** a raw body beside params fields; a query list, struct or `date-time` (no v2 pin); an optional single
  file, a multipart list and an inline object in a multipart body (as before).
  - A list of files **is** pinned on v2 (`Files []io.Reader`, optional, `format:"binary"`; A betaskill.go:298,
    betaskillversion.go:310), and A's `apiform` sends a multipart list by the array format (A
    internal/apiform/encoder.go:183-205, 402-415). It is pinned but not written yet. Until a multipart list is
    written, `multipart_settings.array_format` changes no Go output; once one is, it becomes live. A list of
    strings in a multipart body (the uploads fixtures' `tags`) stays unpinned.
- **JSON-encoded multipart parts** on both surfaces: no pin's params struct declares one.
- **The `indices` array format on v2**, as `query_settings.array_format`, because the runtime would panic.
- **NDJSON request bodies** and **path-parameter escaping** (design §5): a named whole body that is not a raw body
  is refused, and paths are never escaped (part 3, "Path parameters").
- **Form-encoded bodies** (`application/x-www-form-urlencoded`): no Go pin.

### Related

- [Go output observed (v1)](go-output-observed-v1.md) and parts [2](go-output-observed-v1-2.md) to
  [8](go-output-observed-v1-8.md).
- [F15](../02-spec/f15-file-uploads.md), [F19](../02-spec/f19-serialisation-and-presence.md),
  [F23](../02-spec/f23-go.md) and the [M5 Go plan, tasks 2](../07-implementation/phase-2/m5-go-plan-tasks-2-v1.md)
  (task 457).

<!-- source: 03-stainless-reference/go-output-observed-v1.md -->

## Go output observed in public Stainless SDKs (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless that reads an unchanged
`stainless.yml`. This page records the Go shapes seen in four public Stainless-generated SDKs, so the Go target
([F23](../02-spec/f23-go.md)) can match them. It covers **both generated surfaces**: the older `param.Field[T]`
one (called "v1" here) and the newer `param.Opt[T]` one ("v2"). Everything is paraphrased: it describes the
generated code and does not copy it. The page is versioned (`-v1`); a later recon adds a `-v2`, never an overwrite.

Source recon: `.superpowers/sdd/m4-recon/r7-go-observed.md`. Nothing from these repositories was executed.

### Sources

Citations are `path:line@sha7`. A line number is the line in the clone at that SHA. Anything not read directly is
UNCONFIRMED.

| Tag | SDK, ref | Version | Surface | Licence |
|---|---|---|---|---|
| A | `anthropics/anthropic-sdk-go` at `80df704` | v1.31.0 | v2 | MIT |
| H | `kernel/hypeman-go` at `8dd4897` | v0.21.0 | v2 | Apache-2.0 |
| K | `knocklabs/knock-go` at `4b86a0d` | v1.5.0 | v1 | Apache-2.0 |
| O | `OneBusAway/go-sdk` at `f279718` | v1.16.0 | v1 | Apache-2.0 |

**Baselines.** H is the cleanest v2 sample: its generated files carry almost no hand edits, and its
`internal/requestconfig` is the generic v2 template. K and O are the v1 samples, but they are different generator
vintages (see [Vintages](#vintages-knock-go-against-onebusaway)). A carries many hand edits and is not pure
generator output.

### Provenance of a file

This page applies the Go rule of the [M4 design](../07-implementation/phase-2/m4-design-v1.md) (§3.4): a Go file
counts as Stainless evidence when it carries the generated-file banner, or when it belongs to the fixed runtime
set below and is identical across two independent SDKs of the same vintage.

- **Banner.** The first line is a "File generated from our OpenAPI spec by Stainless" comment, naming
  `CONTRIBUTING.md`. It is on every root resource file, every `*_test.go`, `client.go`, `option/*.go`,
  `internal/requestconfig/requestconfig.go`, `internal/version.go`, `internal/apierror`, `packages/pagination` and
  `shared/*`.
- **Commit author is not evidence.** HEAD of A and K is `stainless-app[bot]` "release: X"; HEAD of H and O is a
  human merge of a release PR.
- **Generator-immune directories.** K's `CONTRIBUTING.md` says the generator never modifies `lib/` or `examples/`
  (K:CONTRIBUTING.md@4b86a0d). `lib/` holds only `.keep` in A and K. H's `lib/` is hand-written by humans after an
  initial bot commit (H:lib/cp.go@8dd4897), so it is not evidence.

#### The fixed runtime set

These directories and files have **no banner** but are static copies of a Stainless template. They are the bulk of
the behavioural surface, and a stainlex Go target must emit them verbatim or reimplement them.

| Files | Surface | Notes |
|---|---|---|
| `field.go` | both | v1 `F/Null/Raw` helpers; v2 `String/Int/Bool/Float/Time` returning `param.Opt`. H's `field.go` differs from A's only in package name and import path (diffed 2026-11-10) |
| `internal/apijson/*`, `internal/apiquery/*`, `internal/apiform/*` | both | JSON, query and multipart codecs |
| `internal/testutil/*` | both | `CheckTestServer` and friends |
| `internal/param/field.go` | v1 | holds `Field[T]` |
| `internal/encoding/json/*` (with `sentinel`, `shims`) | v2 | vendored fork of Go 1.24 `encoding/json` |
| `internal/paramutil/*` | v2 | |
| `packages/param`, `respjson`, `ssestream` | v2 | `jsonl` is in A only |
| `internal/requestconfig/requestconfig_test.go` | both | ships as template |

##### Licence of the vendored `encoding/json` fork

- **What it is.** About 4.4k lines in H (4435 in the top-level files, 4685 with `sentinel/` and `shims/`; `decode.go`, `encode.go`, `fold.go`, `indent.go`, `opt.go`, `scanner.go`,
  `stream.go`, `tables.go`, `tags.go`, `time.go`, plus `sentinel/` and `shims/`). Its files open with a comment
  saying it is vendored from a Go 1.24.0 pre-release, and that alterations are found in the `shims` package and in
  comments marked `SHIM()` (H:internal/encoding/json/decode.go:1-3@8dd4897). Edits to the Go files themselves are
  fenced with `// EDIT(begin)` (H:internal/encoding/json/opt.go@8dd4897, which adds a skip-compaction option).
- **Licence.** Each Go source file keeps the original header "Copyright <year> The Go Authors. All rights
  reserved", under a BSD-style licence that points at a `LICENSE` file (years seen: 2010, 2011, 2013, 2016;
  H:internal/encoding/json/decode.go:4-6@8dd4897).
- **No licence file travels with the fork.** The directory holds no `LICENSE`. The repository root `LICENSE` is
  Apache-2.0 (H, K, O) or MIT (A), and is about the SDK, not the fork. The fork's licence is therefore carried only
  by the per-file headers.
- **Consequence for F23.** If stainlex ships the fork in generated SDKs, it must keep the per-file Go Authors
  headers, and should also ship Go's licence text beside it. Go's own `LICENSE` text is not in the clones, so it is
  not quoted here, and the licence name beyond "BSD-style" is UNCONFIRMED from these sources.

#### Hand edits inside generated-looking files (A)

A must not be copied as generator output. Observed hand edits: a `// necessary custom code modification` on
`ContentBlockUnion.Input json.RawMessage` (A:message.go:1457@80df704); `NewTextBlock`-style constructors
(A:message.go:1756-1910@80df704); `init()` decoders that accept a bare string for `[]ContentBlockParamUnion`
(A:message.go:2706-2732@80df704); `CalculateNonStreamingTimeout` (A:client.go:132-141@80df704); a `RequestID` on
`apierror.Error` (the only difference from H); the `anthropic-version` header (A:requestconfig.go:168@80df704); a
custom README; and the packages `bedrock/`, `vertex/`, `aws/`, `toolrunner/` and files `messageutil.go` and
`schemautil.go`. The `jsonl` package is A-only and not confirmed as generated.

### What decides v1 against v2

- **No version key.** No `.stats.yml` or README carries an `edition` or `go_edition` key, and the `X-Stainless-*`
  headers are identical across editions. The only signal is the shape of the output.
- **The module path has no `/vN`.** None of the four has one, including A at v1.31.0 (A:go.mod:1@80df704). A is the
  v2 surface at module version v1.31.0. Its changelog calls the move "migrate to v2" and puts it at 0.2.0-beta.1
  (A:CHANGELOG.md:727@80df704).

| Aspect | v1 (K, O) | v2 (A, H) |
|---|---|---|
| Optional field | `param.Field[T]` from the private `internal/param` | `param.Opt[T]` from the public `packages/param` |
| Required field | `param.Field[T]` too | bare `T`, tag `api:"required"` |
| Omission | `Field.Present` | `json:",omitzero"`, using Go 1.24 semantics through the vendored `encoding/json` |
| Response metadata | `apijson.Field` (`IsNull`, `IsMissing`, `IsInvalid`, `Raw`) in a lower-case `xxxJSON` struct | `respjson.Field` (`Valid`, `Raw`) in an anonymous `JSON struct{...}` |
| Response unions | Go interface, `AsUnion()`, unexported `implementsX()` | one flattened struct, `AsAny()`, `AsVariant()` |
| Request unions | interface `XUnionParam` with an `ImplementsXUnionParam()` marker | struct of `Of*` pointer fields with `Get*()` getters |
| Services in `Client` | `*XService` pointers; `NewClient` returns `*Client` | `XService` values; `NewClient` returns `Client` |
| Constants | plain string constants | typed constants in `shared/constant` (`constant.Text`) |
| `IsKnown()` on enums | present | absent |
| `URLQuery()` | returns `(url.Values)` | returns `(url.Values, error)` |
| Mock server | Prism (K), Steady (O) | Steady (A, H) |
| Idiom | `opts = append(r.Options[:], opts...)` then bare `return` (K only: O and L write v2's form; *fix, 2026-11-13*, [part 4](go-output-observed-v1-4.md#the-v1-services-and-client-task-455)) | `opts = slices.Concat(r.Options, opts)` then `return res, err` |

### Vintages: knock-go against OneBusAway

v1 is not one frozen shape. K (v1.5.0) and O (v1.16.0) differ, and the differences below come from diffing
`internal/requestconfig/requestconfig.go` and the root files. Whether each is generator vintage or per-SDK config is
UNCONFIRMED (item 8). A parity fixture must pin the vintage it was derived from.

| Aspect | K (older) | O (newer) |
|---|---|---|
| HTTP client | `http.DefaultClient` | `default_http_client.go` (also in H) |
| `option/middleware.go` | none | present (also in A, H) |
| `<PREFIX>_CUSTOM_HEADERS` env | none | present (also in H) |
| Body encoding | `json.Marshal` | `json.NewEncoder(...).SetEscapeHTML(true)` (O:internal/requestconfig/requestconfig.go:144@f279718) |
| Query attach | `u + "?" + params` | merges into an existing `RawQuery` |
| `Retry-After` | honoured only in [0, 1 minute) (K:requestconfig.go:363@4b86a0d), `time.Sleep` | any value, floored at 0 (O:requestconfig.go:369-370@f279718), context-aware sleep, body closed before the retry |
| `.stats.yml` | endpoints, spec URL, spec hash, config hash | `configured_endpoints` only (O:.stats.yml@f279718) |
| `release-please` schema | `stainless-api/release-please` | `googleapis/release-please` |
| `go` directive | 1.21 | 1.22 |
| Mock server | Prism | Steady |
| Package base-URL var | `KNOCK_BASE_URL` | `ONEBUSAWAY_SDK_BASE_URL` (the SDK name, not the package name; O:client.go:56@f279718) |

### Repository layout

- **Root, all four.** `client.go`, `field.go`, `aliases.go`, `api.md`, one `<resource>.go` and `<resource>_test.go`
  per resource, `usage_test.go`, `client_test.go`, `go.mod`, `README.md`, `CHANGELOG.md`, `CONTRIBUTING.md`,
  `SECURITY.md`, `LICENSE`, `Brewfile`, `.stats.yml`, `.release-please-manifest.json`, `release-please-config.json`,
  `.devcontainer/`, `.github/`, `.gitignore`.
- **Resource file names** are the lowercase concatenation of the resource path (`betamessagebatch.go`,
  `instancesnapshotschedule.go`, `tenantbulk.go`). A sub-resource has its own file and its own `XService`.
- **`aliases.go`.** v2 declares private aliases `paramUnion = param.APIUnion` and `paramObj = param.APIObject`, for
  embedding, then `type Error = apierror.Error` and aliases to `shared` types (A:aliases.go:1-30@80df704). v1 holds
  only `type Error = apierror.Error`.
- **`shared`.** K has a root `shared.go` and `shared/union.go`. A and H have `shared/shared.go` and
  `shared/constant/constants.go` (H's constants file exists and differs from A's by content, as the API types
  differ).
- **`option/`.** `requestoption.go` everywhere; `middleware.go` in A, H and O. Where K's middleware type lives is
  UNCONFIRMED.
- **`internal/`.** v2 (A, H): `apierror apiform apijson apiquery encoding/json paramutil requestconfig testutil`
  and `version.go`. v1 (K, O): `apierror apiform apijson apiquery param requestconfig testutil` and `version.go`.
- **`packages/`.** v2: `param`, `respjson`, `ssestream`, and `pagination` when the spec paginates (A; H has none).
  v1: `pagination` only (K); O has no `packages/` directory.
- **`scripts/`.** `bootstrap`, `format`, `lint`, `test`, `mock` (A, K, O) and `utils/upload-artifact.sh` (A, H, O).
  `lint` is `go build ./...`; `format` is `gofmt -s -w .`; no golangci-lint appears in any script or Brewfile. K's
  `CONTRIBUTING.md` mentions a `./scripts/build` that does not exist.
- **Module and dependencies.** Module `github.com/<org>/<repo>` with no `/vN`. All four depend on `tidwall/gjson`
  and `sjson` (gjson 1.14.4 in K and O, 1.18.0 in A and H; sjson 1.2.5). The `go` directive is 1.21 (K), 1.22 (O),
  1.23.0 with a toolchain line (A) and 1.24.0 (H).
- **Release config.** `release-please-config.json` is identical in all four apart from `$schema`: `v` in the tag, no
  component in the tag, prerelease versioning, `bump-minor-pre-major` true, PR title `release: ${version}`. The tail
  of `changelog-sections` is UNCONFIRMED. The manifest is `{".": "<version>"}`.
- **CI.** `ci.yml` has `build` (only on `stainless-sdks/*` repos, which uploads a tarball), `lint` and `test`. It uses
  `actions/setup-go` with `go-version-file: ./go.mod` and no matrix. The newer template pins actions by SHA. The
  extra workflows in A, H and O are probably customer-added (stlc-* in O are the exception, a sync with a Stainless
  staging branch); this is UNCONFIRMED. The `build` job's hosted upload is a hosted piece stainlex does not emit (P8).

### Client

- **Constructor.** `NewClient(opts ...option.RequestOption)` returns `*Client` (v1; K:client.go:51@4b86a0d) or
  `Client` (v2; A:client.go:50@80df704). `Client` holds `Options` then one field per resource. `NewClient` prepends
  `DefaultClientOptions()` to the caller's options and passes the merged list to every `NewXService`.
- **`DefaultClientOptions()`.** Order: `WithEnvironmentProduction()`, `<PREFIX>_BASE_URL`, then the auth env vars,
  all through `os.LookupEnv` (K:client.go:36-47@4b86a0d). The newer template (H, O) also puts
  `WithHTTPClient(defaultHTTPClient())` first and reads `<PREFIX>_CUSTOM_HEADERS`, newline-separated `Name: value`
  pairs (H:client.go:34-52@8dd4897).
- **Environment.** `WithEnvironmentProduction()` sets a default base URL used only when `BaseURL` is unset
  (K:option/requestoption.go:261-265@4b86a0d). H's "production" is `http://localhost:8080/`, the spec's server.
- **Auth.** Bearer is `WithHeader("authorization", "Bearer "+v)` (K, H). A uses an `X-Api-Key` header and a separate
  bearer option. O sends the key as the `key` query parameter and rejects an empty string.
- **Generic options, identical in all four.** `WithBaseURL` (adds a trailing slash to a non-empty path),
  `WithHTTPClient` (an interface with `Do`), `WithMiddleware`, `WithMaxRetries` (panics below zero),
  `WithHeader/HeaderAdd/HeaderDel`, `WithQuery/QueryAdd/QueryDel`, `WithJSONSet/JSONDel` (through `sjson`),
  `WithResponseBodyInto`, `WithResponseInto`, `WithRequestBody(contentType, body)`, `WithRequestTimeout`.
  `Client` has `Execute/Get/Post/Put/Patch/Delete(ctx, path, params, res, opts...)`.
- **Default headers.** `User-Agent: <SdkName>/Go <version>` (K "Knock/Go", H "Hypeman/Go", A "Anthropic/Go", O
  "OnebusawaySDK/Go"); `Accept: application/json`; `X-Stainless-Retry-Count: 0`, rewritten per attempt unless the
  caller set it; `X-Stainless-Timeout`, deleted when no timeout is set. The platform headers are `Lang: go`,
  `Package-Version`, `OS`, `Arch`, `Runtime: go` and `Runtime-Version`.
- **OS header defect.** The OS switch compares against `"window"`, not `"windows"`, so Windows reports
  `Other:windows` (A:internal/requestconfig/requestconfig.go:35-50@80df704). A parity fixture should record it
  as observed behaviour, and F23 decides whether to copy it.
- **Timeout.** No default request timeout; the README says requests do not time out and tells callers to use a
  context (K:README.md:226-228@4b86a0d). `WithRequestTimeout` applies per attempt, and only if earlier than the context
  deadline. The newer template (H, O) installs a client that clones `http.DefaultTransport` and sets a 10-minute
  `ResponseHeaderTimeout`, but only when the default transport is a stdlib `*http.Transport`; a wrapped transport is
  kept unchanged (H:default_http_client.go:7-30@8dd4897).
- **Retries.** Default `MaxRetries` is 2 (K:requestconfig.go:162@4b86a0d). A request is not retried when its body
  cannot be replayed. It is retried on a transport error, on an `x-should-retry` of true, and on 408, 409, 429 and
  5xx; `x-should-retry` false stops it (A:requestconfig.go:247-270@80df704). Delay: `Retry-After-Ms`, then
  `Retry-After` (seconds or an HTTP date), else `0.5s * 2^n` capped at 8s, minus a random jitter of up to a quarter
  (A:requestconfig.go:364-376@80df704). The honouring cap differs by vintage (see the table above).

### Request parameters

#### v1 (K)

- Every field is `param.Field[T]`, required or not. Tags are `json:"name"` or `json:"name,required"`, and
  `query:"name"`. `MarshalJSON` is `apijson.MarshalRoot(r)` (K:tenant.go:213-215@4b86a0d). The `required` tag only
  documents; null is sent with `Null[T]()`.
- `Field[T]` holds `Value`, `Null`, `Present` and `Raw` (K:internal/param/field.go@4b86a0d). `F(v)` sets `Present`;
  `Null[T]()` sets `Null` and `Present`; `Raw[T]`, given any value, overrides the value (K:field.go:13-35@4b86a0d). An
  interface-typed field needs explicit type arguments.
- `ExtraFields map[string]interface{}` with tag `json:"-,extras"`.
- Request unions are interfaces with a marker method; primitive variants come through `shared.UnionString`,
  `UnionBool`, `UnionInt` and `UnionFloat`.
- Naming: a shared model's param gets a `Param` suffix (`TenantRequestParam`); an endpoint body is
  `<Resource><Method>Params`; an inline child is `<Parent>Params<Prop>`; a nested shared model is
  `TenantRequestSettingsParam`.
- Path parameters are positional. An empty one returns `errors.New("missing required id parameter")` before the
  request (K:tenant.go:66-69@4b86a0d). A method with an unspecified 200 returns `(res *string, err error)`.

#### v2 (A, H)

- Required primitive: bare `T` with `json:"x" api:"required"`. Optional primitive: `param.Opt[T]` with
  `json:"x,omitzero"`. Optional struct, map, slice or string enum: `json:"x,omitzero"`. The embedded `paramObj`
  comes last (H:volume.go:151-161@8dd4897). A required struct-valued field adds a doc line "The property X is
  required." or "The properties A, B are required." (H:instance.go:1485-1527@8dd4897).
- `MarshalJSON` goes through `param.MarshalObject(r, (*shadow)(&r))` with `type shadow T`; `UnmarshalJSON` goes
  through `apijson.UnmarshalRoot` (H:volume.go:163-169@8dd4897).
- Query-only fields are `query:"x,omitzero" json:"-"`; header fields are `header:"x,omitzero" json:"-"`, with the
  method adding `option.WithHeaderAdd` per element (A:model.go:307-309@80df704). `URLQuery()` returns an error too.
  A mixed query plus raw-body call sends an `io.Reader` through `option.WithRequestBody` (H:volume.go:60-110@8dd4897).
- `param.Opt[T comparable]` is a value plus a status (omitted, null, included). It has `NewOpt`, `Null[T]()`,
  `Valid()`, `Or(v)`, `String()`; the package also has `NullStruct[T]()`, `Override[T]` (taking any value), `SetJSON`,
  `IsOmitted`, `IsNull`, `SetExtraFields` and a `param.Omit` sentinel (A:packages/param/option.go:1-80@80df704).
  Nullable: a primitive uses `Opt[T]` plus `param.Null[T]()`; a struct uses `NullStruct[T]()`; map and slice nulls
  are named in a doc comment only.
- Request unions are a struct of `Of<Variant> *T` fields tagged `json:",omitzero,inline"`, with `paramUnion`
  embedded. `MarshalJSON` goes through `param.MarshalUnion`. `Get<Prop>() *T` getters read through the variants
  (A:message.go:1950-2090@80df704). Constructors `<Union>ParamOf<Variant>(args...)` use generics for union-typed
  required arguments (A:message.go:2797-2803@80df704).
- Constants: `Type constant.Text` with tags `json:"type" default:"text"`, and a comment saying the field can be
  elided and marshals its zero value as `"text"` (A:message.go:5360-5368@80df704). Each type has `Default()` and a
  `MarshalJSON` that fills the default when empty, and there is `ValueOf[T]()`
  (A:shared/constant/constants.go:20-40@80df704).
- Multipart: `MarshalMultipart()` builds a `multipart.Writer` and calls `apiform.MarshalRoot`. A delete with no body
  returns only `error` and sets `Accept: */*` (H:volume.go:62-72@8dd4897).
- Method names: `New`, `Get`, `List`, `Update`, `Delete`, then custom ones (config `retrieve` gives `Get`: O
  agency.go:37-38@f279718, H device.go:50@8dd4897; *added 2026-11-14*, task 455); a streaming method is
  `<Method>Streaming`; a paged one has `ListAutoPaging`. Whether the `remove_params_suffix` setting is supported by
  the Go target is UNCONFIRMED: no instance appears.

### Responses

#### v1 (K)

- A value-typed struct with tags `json:"id,required"`, `json:"name,nullable"`, and untagged optional fields, an
  optional `ExtraFields`, and `JSON <lcType>JSON` with `json:"-"`. The companion `tenantJSON` holds one
  `apijson.Field` per property, a `raw` string and `ExtraFields`; `UnmarshalJSON` is `apijson.UnmarshalRoot`
  (K:tenant.go:121-148@4b86a0d). `IsNull()` is true for null **or** missing; `IsMissing()` and `IsInvalid()` tell
  them apart (K:internal/apijson/field.go:7-24@4b86a0d).
- Unions: a struct embeds a private `union XUnion` and exposes `AsUnion()`, with the doc "Possible runtime types of
  the union are ...". Variants implement an unexported `implementsX()`. An `init()` registers
  `apijson.RegisterUnion(reflect.TypeOf((*XUnion)(nil)).Elem(), "<discriminator or empty>", apijson.UnionVariant{...})`
  (K:message.go:562-575, 835-880@4b86a0d).
- Enums: `type MessageStatus string`, a const block, and an `IsKnown()` switch (K:message.go:459-477@4b86a0d).

#### v2 (A, H)

- Fields tagged `json:"x" api:"required"` or `api:"nullable"`, then a trailing anonymous `JSON struct{...}` of
  `respjson.Field` per property, `ExtraFields` and `raw`, with the comment "JSON contains metadata for fields,
  check presence with [respjson.Field.Valid]." `RawJSON()` has a value receiver (H:volume.go:93-126@8dd4897).
  `respjson.Field.Valid()` is true above the invalid status; `Raw()` is empty when omitted.
- `ToParam()` on a response object turns it into a request param, with a warning that param-only fields are absent
  (H:ingress.go:139-150@8dd4897).
- Unions: one flattened `XUnion` struct holding every variant property ("This field is from variant [V]."), a
  `Type string` discriminator documented `Any of "text", ...`, `AsAny()` switching on the discriminator, `AsText()`
  re-unmarshalling the raw JSON, `RawJSON()` and `UnmarshalJSON`. A shared nested object becomes an implicit
  sub-union. Primitive variants are `OfString string` with tag `json:",inline"`. The registration is
  `apijson.RegisterUnion` with the discriminator key `"type"` and one `apijson.Discriminator[V]` per variant (A:message.go:1436-1640, 2735-2746@80df704).
  *Correction, 2026-11-14:* that is a params union; no response union is registered ([part 5](go-output-observed-v1-5.md#corrections-to-part-1)).
- Enums: the type and a const block, with **no** `IsKnown` (none of the H instance file's enums has one). The
  property doc ends `Any of "a", "b".` Enum types seen: `InstanceNewParamsHypervisor` with constants such as
  `InstanceNewParamsHypervisorCloudHypervisor` (H:instance.go:1570-1578@8dd4897).
- Timestamps are `time.Time` with a `format:"date-time"` tag (H:volume.go:100@8dd4897).
- A non-JSON content type decodes only into `*string`, `**string` or `*[]byte`, and is otherwise an error
  (A:requestconfig.go:530-552@80df704).

### Naming

- **Casing.** Exported PascalCase from snake_case: `created_at` gives `CreatedAt`, `size_gb` gives `SizeGB`,
  `icon_url` gives `IconURL`, `phone_number` gives `PhoneNumber`.
- **Initialisms observed upper-cased:** `ID`, `URL`, `API`, `HTTP`, `JSON`, `IP`, `GPU`, `CPU`, `SMS`, `PDF`,
  `HTML`, `GB`, `MCP`.
- **Observed NOT upper-cased:** `Tcp` (`HealthCheckTcp`), `Io` (`DiskIoBps`), `Ms` (`DurationMs`, `MsTeams`),
  `Uuid` (`MdevUuid`), `Json` (`JsonContent`). So the rule is a closed list and not "any acronym". The full list
  is UNCONFIRMED: it comes from a grep over the four repositories only.
- **Enum constants** are `<EnumTypeName><PascalValue>`. The separators `-_.:/ @` are dropped and the next letter is
  capitalised: `"message.delivery_attempted"` gives `MessageEventTypeMessageDeliveryAttempted`; `"image/jpeg"`
  gives `Base64ImageSourceMediaTypeImageJPEG`; digits stay, as in `ModelClaudeOpus4_6` for `"claude-opus-4-6"`
  (A:message.go:4040, 4051, 128-130@80df704). The value `"5m"` on `CacheControlEphemeralTTL` becomes
  `CacheControlEphemeralTTLTTL5m`, with the property name inserted; whether that is general is UNCONFIRMED
  (A:message.go:509-513@80df704).
- **Services.** `<Resource>Service` and `New<Resource>Service(opts...)`. `Options` comes first, then sub-services
  as exported fields named by sub-resource. Every service carries a doc paragraph saying it does not read the
  environment and must not be instantiated directly (K:tenant.go:27-40@4b86a0d; H:instance.go:32-51@8dd4897).
- **Nested and inline names.** A response child is `<Parent><Prop>`; an inline param is `<Parent>Params<Prop>`;
  a response union ends `Union`; a v1 request union ends `UnionParam`; a v2 request union ends `Union` or
  `UnionParam` and both are seen (`ContentBlockParamUnion`, `ToolChoiceUnionParam`). A method-specific response is
  `<Resource><Method>Response`.
- **Top-level structs** that embed `paramObj` always end in `Param` or `Params`.

### Query, multipart and path

- **Query settings.** `apiquery.QuerySettings{ArrayFormat, NestedFormat}` is set per params struct and is
  spec-driven, not one default: K brackets/brackets (33 uses), O repeat/brackets (17), A comma/brackets (7),
  H comma/brackets (12). Array formats: comma, repeat, indices, brackets; nested formats: brackets, dots
  (K:internal/apiquery/encoder.go:204-310@4b86a0d).
- **Path parameters.** Built with `fmt.Sprintf("v1/tenants/%s", id)`. No `url.PathEscape` appears in any root file
  (zero matches in all four). Whether escaping happens in the URL join is UNCONFIRMED.
- **Multipart.** Files are `io.Reader`. The default part filename is `anonymous_file` and the content type is
  `application/octet-stream`; a `Name()` or `ContentType()` method overrides them, and `File(...)` (v2) or
  `FileParam(...)` (v1) builds one (H:internal/apiform/encoder.go:378-379@8dd4897). Multipart JSON parts are sent as
  JSON.
- **Body selection** in `NewRequestConfig`: a `json.Marshaler`, then an `apiform.Marshaler`, then an
  `apiquery.Queryer`, then `[]byte`, then `io.Reader`, then a default JSON encode (K:requestconfig.go:95-145@4b86a0d).

### Pagination and streaming

- **Pages** live in `packages/pagination` and are named for the spec's pagination scheme (K `EntriesCursor[T]`,
  `ItemsCursor[T]`; A `Page[T]`, `TokenPage[T]`, `PageCursor[T]`). A page holds the data array, the page-info
  fields, `JSON`, and private `cfg` and `res`. `GetNextPage()` returns `nil, nil` at the end; `SetPageConfig(cfg,
  res)` is called by the list method (K:pagination.go:34-90@4b86a0d; A:pagination.go:21-93@80df704). The naming rule
  is spec-config driven and its rule is UNCONFIRMED.
- **Auto-pager.** `XAutoPager[T]` with `Next()`, `Current()`, `Err()`, `Index()`. A service's `ListAutoPaging` wraps
  `List`. An unpaginated list returns `*[]T` (H:volume.go:54@8dd4897).
- **SSE.** `ssestream.Stream[T]` with `Next`, `Current`, `Err`, `Close`; a `Decoder` interface; `RegisterDecoder` by
  content type; a default `text/event-stream` decoder (A:packages/ssestream/ssestream.go:15-195@80df704). A
  streaming method is `<Method>Streaming` and sets `option.WithJSONSet("stream", true)` in A. H streams `string`
  events. The v1 SDKs have no streaming, so the v1 shape is UNCONFIRMED.

### Errors

- **One type.** `apierror.Error` re-exported as `<pkg>.Error`, with `StatusCode`, `Request`, `Response` and a raw
  JSON holder, and methods `Error()`, `DumpRequest(bool)`, `DumpResponse(bool)`, `UnmarshalJSON`, `RawJSON`.
  `Error()` formats as method, URL, status and raw body.
- **Built** when the status is 400 or above; the body is read and re-attached, then decoded. A transport error is
  returned unwrapped (A:requestconfig.go:496-512@80df704).
- **No 409 type and no per-status error types** in any of the four. A's `shared.*Error` types are API body models,
  not exception types. 409 appears only in the retry list. Callers use `errors.As(err, &apierr)`.

### Tests, README and `api.md`

- **Tests.** One `Test<Resource><Method>[WithOptionalParams]` per endpoint, in package `<pkg>_test`, against a mock
  server at `http://localhost:4010` (override `TEST_API_BASE_URL`), guarded by `testutil.CheckTestServer` (skips on
  `SKIP_MOCK_TESTS`). On error they log `DumpRequest(true)` then fail. `client_test.go` has the retry-header, retry
  delay and context tests, using a closure transport (H:client_test.go:15-60@8dd4897). Param style: v1 `F(...)`, v2
  `String("x")` and struct literals.
- **Mock.** Prism (K: `@stainless-api/prism-cli@5.8.5`, run by `scripts/mock`; the `@stoplight/prism-cli@~5.3.2` in K's `scripts/test:46` is only a help-text hint naming a different package) or Steady (`@stdy/cli`, 0.20.2 in A, 0.22.1 in O, both from `scripts/mock`), reading the spec URL from
  `.stats.yml`. Steady is a hosted-vendor tool name; stainlex does not emit it (P8) and F23 decides the mock story.
- **README** (H, K, O template): sections Installation, Requirements, Usage, Request fields, (v2) Request unions,
  Response objects, (v2) Response Unions, RequestOptions, Pagination, Errors, Timeouts, File uploads, Retries, raw
  response data, custom requests, Middleware, Semantic versioning, Contributing. A's README is customised.
- **`api.md`** lists, per resource, Params Types, Response Types and Methods, each with a hyperlinked signature
  (H:api.md:1-50@8dd4897).

### UNCONFIRMED

Each item follows the D38 rule: stainlex does not guess it, and F23 either settles it from a new sample or labels it.

1. The full initialism list (only observed instances above).
2. Whether `remove_params_suffix` affects the Go target.
3. The v1 SSE streaming shape (K and O have none).
4. Path-parameter escaping beyond `fmt.Sprintf` (the URL join was not traced).
5. Whether the digit-leading enum rule (`...TTLTTL5m`) is general.
6. H's `shared/constant` contents against A's. (H's `field.go` is now confirmed as A's modulo package.)
7. The tail of `changelog-sections` in the release-please config.
8. Which K-against-O differences are generator vintage and which are per-SDK config.
9. Which of A's edits are Stainless "custom code" patches and which are hand edits (treated as hand edits).
10. The pagination type naming rule.
11. Where K's middleware type lives.
12. The licence name of the vendored `encoding/json` fork beyond "BSD-style", and the text to ship beside it.
13. Whether the v1 runtime files are admissible under the M4 design's §3.4 rule. The rule needs identity across two independent SDKs of the same vintage, and K and O are different vintages. Diffed K against O (2026-11-10): `internal/param` is identical; root `field.go`, `internal/apijson`, `apiquery`, `apiform` and `testutil` differ (70, 29, 40 and 4 changed lines in the last four). So only `internal/param` is shown identical, and the rest of the v1 runtime is not yet admissible.

### Related

- [Go output observed, continued](go-output-observed-v1-2.md): the skeleton's runtime files and their evidence (2026-11-12).
- [Go output observed, part 3](go-output-observed-v1-3.md): the M5b evidence and the design §5 verdicts (2026-11-13).
- [Go output observed, part 5](go-output-observed-v1-5.md) and [part 6](go-output-observed-v1-6.md): the v2 responses (2026-11-14) and params (2026-11-16). It corrects this page's v2 union registration and settles UNCONFIRMED item 6.
- [Go target](targets/go.md) and [F23](../02-spec/f23-go.md): the target's keys and the feature that builds this.
- [TypeScript output observed](typescript-output-observed.md): the style model for this page.
- [M4 design](../07-implementation/phase-2/m4-design-v1.md): the provenance rule and the fixed runtime set.

<!-- source: 03-stainless-reference/openapi-extensions.md -->

## OpenAPI extensions — the `x-stainless-*` catalogue

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. Stainless also read vendor extensions placed directly in the OpenAPI spec.
This page lists every one that was documented: where it goes, the shape of its value, what it does, and which
stainlex feature honours it.

The umbrella feature is [F8](../02-spec/f08-openapi-extensions.md). The Owner column names the feature that
implements each individual behaviour.

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [X] | https://www.stainless.com/docs/openapi/extensions/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [TF] | https://www.stainless.com/docs/terraform/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |

### Background

- **Extensions and config can be combined.** Many extensions have a config equivalent, and the two can be
  used together [X].
- **Some exist only as extensions.** A few have no config equivalent at all.
- **They can be added without editing the spec.** Use `openapi.transforms` with a `merge` command
  ([config reference](config-reference-readme-openapi-settings.md)).
- **Precedence when both are set.** A method already configured in `stainless.yml` makes Stainless ignore the
  annotation and raise `Method/XStainlessAlreadyConfigured` [D].

---

### Operation extensions (on Operation Objects)

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-method` | operation | dotted string `resource.sub.method` (prefix `$client.` for client-level), or an object with `path` plus any Method config key | Names the resource and method for the operation, as if it were declared under `resources`. Diagnostics for invalid or duplicate use: `Method/XStainlessInvalid`, `Method/XStainlessInvalidSyntax`, `Method/XStainlessDuplicate`. [X] | [F6](../02-spec/f06-resources-and-methods.md) |
| `x-stainless-snippets` | operation | map of language → code string | Hand-written snippets that replace the generated examples in API docs. It is also the output format of `openapi.code_samples: stainless` [DI]. [X] | [F36](../02-spec/f36-code-samples.md) |
| `x-stainless-deprecation-message` | operation or schema with `deprecated: true` | string | Deprecation text used in docs and language annotations such as Java `@Deprecated`. Without `deprecated: true` it raises `Schema/DeprecationMessageWithoutDeprecation` [D]. [X] | [F6](../02-spec/f06-resources-and-methods.md) |
| `x-stainless-examples` | operation | object or array: title, per-language request code, response | Custom examples shown in the generated API docs. [X] | [F45](../02-spec/f45-docs-site.md) |

### Schema extensions (on Schema Objects)

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-model` | schema | dotted `resource.model` (`$shared.` allowed), or an object with `path` plus any Model config key | Declares the schema as a named model, so it is not inlined everywhere it is used. Invalid syntax raises `Model/XStainlessInvalid` or `Model/XStainlessInvalidSyntax`. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-skip` | schema (also property or parameter schemas, via transforms) | `true` or a list of languages | Leaves the schema out of every SDK, or out of the listed languages only. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-model-skip` | schema | `true` or a list of languages | Stops the schema becoming a named model while keeping it as an inline type. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-model-only` | schema | list of languages | Generates the named model only in the listed languages. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-override-schema` | schema | a Schema Object | Swaps in a different schema at generation time, for example one that the mock server cannot handle. [X] | [F8](../02-spec/f08-openapi-extensions.md) |
| `x-stainless-param` | top-level request-body schema, or parameter | `false` or a name string | `false` stops a named params type being generated; a string renames that type. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-empty-object` | schema or parameter | boolean | Marks an object with no properties and `additionalProperties: false` as a deliberately empty object rather than an unknown type. [X] | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `x-stainless-any` | schema | `true` | Confirms that a `{}` schema really means "any JSON value", which silences the diagnostic. [X] | [F7](../02-spec/f07-models-and-naming.md) |

### Naming and enums

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-naming` | schema or property | map language → map of name category (such as `type_name` or `method_argument`) → name | Overrides generated names per language and per usage. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-variantName` | a variant inside `oneOf`/`anyOf` | string | Names a union variant explicitly. Only a model name ranks above it in variant naming [E]. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-renameMap` | enum schema | map new name → original value | Gives enum members usable identifiers, for example for numeric values. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-const` | single-value enum | boolean | Promises the enum will never grow. SDKs may then fill the value in automatically. If the enum has more than one member, `Schema/ConstEnumHasMultipleMembers` is raised. [X] | [F7](../02-spec/f07-models-and-naming.md) |
| `x-stainless-nominal` | enum schema | boolean (alias by default) | Makes the enum a distinct type instead of an alias. Go only. [X] | [F23](../02-spec/f23-go.md) |
| `x-stainless-enum-deprecations` | enum schema | array parallel to `enum`: `false`, `true` or a message | Deprecates individual enum members. [X] | [F7](../02-spec/f07-models-and-naming.md) |

### Pagination

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-pagination-property` | properties inside `pagination[].request` and `pagination[].response` in the config, not in the spec itself | `{purpose, from_header?, is_top_level_array?, required?}` | Gives a field its role in a page scheme. All 17 purposes are listed in the [client and runtime reference](config-reference-client-and-runtime.md). [X][R] | [F13](../02-spec/f13-pagination.md) |

### Request behaviour

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-useDefault` | parameter or schema | boolean | Sends the schema `default` when the caller omits the value. Works on top-level params only. By default, the SDK never sends defaults. [X] | [F19](../02-spec/f19-serialisation-and-presence.md) |
| `x-stainless-soft-required` | parameter only | boolean | Makes the parameter required in the method signature without enforcing it on the wire. [X] | [F6](../02-spec/f06-resources-and-methods.md) |

### Authentication

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-auth` | security scheme, in the spec's `components.securitySchemes` or the config's `security_schemes` | `{scheme_keyword?, disable_base64?}` | `scheme_keyword` replaces the `Authorization` prefix, for example `Token` instead of `Bearer`. `disable_base64` (basic auth only) sends the credentials unencoded. Documented in [R] and [C], not on [X]. | [F11](../02-spec/f11-authentication.md) |

### Language-specific

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-typescript-use-array-suffix` | schema | `true` | Gives the type an `Item` suffix wherever the schema appears as an array element. It exists only so older SDKs keep their names. [X] | [F21](../02-spec/f21-typescript.md) |
| `x-stainless-go-rename-response-model` | schema | `true` | Advised by the `Go/AddedParamsSuffix` diagnostic. It keeps a param-only model's previous Go name after the model starts appearing in responses. Documented only in [D]; its exact semantics are UNCONFIRMED. | [F23](../02-spec/f23-go.md) |

### Terraform extensions

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-terraform-configurability` | property schema | `required`, `optional`, `computed` or `computed_optional` | Overrides the inferred configurability of the attribute. Useful when the API fills in a value whose default the spec does not state. [X][TF] | [F29](../02-spec/f29-terraform.md) |
| `x-stainless-collection-type` | array property | `list` (default) or `set` | Chooses a Terraform list or set attribute. [X] | [F29](../02-spec/f29-terraform.md) |
| `x-stainless-terraform-always-send` | computed or computed-optional property | boolean | Always includes the attribute in update requests, taking the value from state when the user has not set it. [X] | [F29](../02-spec/f29-terraform.md) |

### Media type extensions

| Extension | Placement | Value | What it does | Owner |
|---|---|---|---|---|
| `x-stainless-only` | Media Type Object, for example under `requestBody.content.multipart/form-data` | list of languages | Uses this media type only when generating the listed languages. [X] | [F8](../02-spec/f08-openapi-extensions.md) |

### Where each extension may be placed

| Extension | On schemas | On parameters |
|---|---|---|
| useDefault | yes | yes |
| empty-object | yes | yes |
| soft-required | no | yes |
| param | yes | yes |

Source: [X].

---

### Related, but not `x-stainless-*`

- **Docs-tool extensions.** `x-codeSamples` and `x-readme.samples-languages` are written into the output spec
  by `openapi.code_samples` for third-party docs tools [DI]. See [docs platform](docs-platform.md).

### Gaps (UNCONFIRMED)

- **Webhooks.** The extensions page has a "Webhooks" heading with nothing under it [X]. No webhook extension
  is documented.
- **`x-stainless-snippets` languages.** The example on [X] uses `node`. Whether other target names are
  accepted as keys is UNCONFIRMED.
- **Precedence.** When both are present, the precedence between `x-stainless-naming` and `custom_casings`
  is UNCONFIRMED. It is still unconfirmed after the 2026-11-02 research, which found no source that states it.
- **`x-stainless-naming` placement (researched 2026-11-02).** The documented placements are:
  - schemas, with category `type_name` ([X], and the Java and Python diagnostics);
  - property schemas, with category `property_name` (the `Schema/PropertyNameCollision` diagnostic);
  - property schemas through a `merge` transform, with category `method_argument`.

  Anthropic's spec also places it on inline `anyOf` variants and on array `items`, with categories
  `model_name` and `variant_constructor`, but never with a `typescript` or `node` key. **No source places
  it on an operation**, so that placement is UNCONFIRMED. See
  [raw 09 §4](../99-method/raw/09-m1b-research.md#4-q14-x-stainless-naming-placement-and-precedence).
- **TypeScript output (researched 2026-11-02).**
  - `x-stainless-empty-object` gives a named empty interface in both request and response types.
  - `x-stainless-typescript-use-array-suffix` names the array item as its singular plus `Item`
    (`Request.RequestItem`).
  - `x-stainless-param` on a header parameter's schema renames that argument (`betas`).

  See [TypeScript output observed](typescript-output-observed.md).
- **`x-stainless-auth` precedence.** The config's `security_schemes` overrides the spec's
  `components.securitySchemes` [R], so the config wins when both set it. The client page's example writes
  the spec key as `security_schemes`. That reads as a slip, because the same page uses `securitySchemes`
  elsewhere [C].
- **Count.** 28 extensions are documented in all:
  - 26 on [X];
  - `x-stainless-auth`, from [R] and [C];
  - `x-stainless-go-rename-response-model`, from [D].

<!-- source: 03-stainless-reference/overview.md -->

## Stainless — product overview

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page describes Stainless as a product: what went in, what came out,
which parts were hosted, who used it, and where the wind-down stands. The rest of this folder documents each
part in detail ([index](index.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [HOME] | https://www.stainless.com/docs/ |
| [L] | https://www.stainless.com/docs/llms.txt |
| [QS] | https://www.stainless.com/docs/quickstart-studio/ |
| [PUB] | https://www.stainless.com/docs/sdks/publish/ |
| [BLOG] | https://www.stainless.com/blog/stainless-is-joining-anthropic |
| [PR] | https://www.stainless.com/pricing |
| [SC] | https://scalar.com/resources/stainless-wind-down (a competitor's account) |
| [S] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json |

### What Stainless was

Stainless was a hosted generator. From an OpenAPI spec, it produced SDKs in many languages, plus a docs site,
a CLI, an MCP server and more [HOME]. It was founded in early 2022 [BLOG].

Its pitch was SDKs that read as hand-written: idiomatic in each language, light on dependencies, and kept in
step with the API on every spec change.

### Inputs

| Input | What it carries | Reference |
|---|---|---|
| OpenAPI spec (3.0 or 3.1) | Endpoints, schemas, security. Swagger 2 must be converted first | [OpenAPI extensions](openapi-extensions.md) |
| `stainless.yml` | SDK structure (resources, methods, models), client options, pagination, streaming, README examples, targets, publishing, transforms, editions | [Config reference](config-reference.md) |
| `x-stainless-*` extensions in the spec | Per-operation and per-schema hints | [OpenAPI extensions](openapi-extensions.md) |
| Custom code | Hand-written commits on the SDK's integrated branch | [Repo and release](repo-and-release.md) |

The machine schema for `stainless.yml` was served at `app.stainless.com/config.schema.json`. That URL now
returns HTTP 522. A Wayback capture dated 2026-05-17 survives [S]. It requires `organization`,
`environments`, `resources` and `readme`.

### Outputs

| Output | Target | Stainless maturity | Page |
|---|---|---|---|
| TypeScript SDK | `typescript` (formerly `node`) | GA | [TypeScript](targets/typescript.md) |
| Python SDK | `python` | GA | [Python](targets/python.md) |
| Go SDK | `go` | GA | [Go](targets/go.md) |
| Java and Kotlin SDKs | `java`, `kotlin` | GA (2025-03) | [Java](targets/java.md), [Kotlin](targets/kotlin.md) |
| Ruby SDK | `ruby` | GA (2025-05) | [Ruby](targets/ruby.md) |
| PHP SDK | `php` | GA (2026-01) | [PHP](targets/php.md) |
| C# SDK | `csharp` | GA (2026-01) | [C#](targets/csharp.md) |
| Terraform provider | `terraform` | GA per changelog; the docs banner still said "experimental" | [Terraform](targets/terraform.md) |
| CLI | `cli` | GA (2026-01) | [CLI](targets/cli.md) |
| MCP server | `typescript.options.mcp_server` | Experimental | [MCP](targets/mcp.md) |
| Decorated OpenAPI repo | `openapi` | — | [OpenAPI](targets/openapi.md) |
| PostgreSQL extension | `sql` | Experimental | [SQL](targets/sql.md) |
| Docs site and API reference | Docs Platform | Public beta | [Docs platform](docs-platform.md) |
| Code samples in the spec | `openapi.code_samples` | — | [Docs platform](docs-platform.md) |

**Around each SDK.** Stainless also generated:
- a README and `api.md`;
- tests that run against a mock server;
- a changelog and release PRs;
- CI and publish workflows ([repo and release](repo-and-release.md)).

**Shared runtime behaviour.** Every SDK behaved the same way on retries, timeouts, pagination, streaming,
errors and similar concerns ([SDK runtime features](sdk-runtime-features.md)).

### Hosted pieces

Stainlex must replace each of these locally, or drop it ([P8](../01-principles/principles.md)).

| Hosted piece | What it did | Reference |
|---|---|---|
| Generator service | All generation ran on Stainless servers, triggered from the Studio, the `stl` CLI, the GitHub Action or spec polling | [Platform workflow](platform-workflow.md) |
| Studio | Web editor for the spec and config, with SDK preview, builds, diagnostics, branches and AI commit messages | [Platform workflow](platform-workflow.md) |
| Config repo and staging repos | Stainless-owned git repos, in the `stainless-sdks` org | [Repo and release](repo-and-release.md) |
| Stainless GitHub App (`stainless-app[bot]`) | Pushed code to production repos, opened release and conflict PRs, OIDC for the Action | [Repo and release](repo-and-release.md) |
| Preview package hosting | `pkg.stainless.com` tarballs and staging Maven repos | [Repo and release](repo-and-release.md) |
| Docs hosting | `*.stldocs.app` on Cloudflare, plus the SDKJSON and search APIs | [Docs platform](docs-platform.md) |
| MCP hosting and docs API | `*.stlmcp.com` (deprecated), and the docs-search API behind the MCP docs tool | [MCP](targets/mcp.md) |
| Stainless API | Projects, branches, configs (including `guess`), builds (including `compare`), diagnostics, target outputs, orgs, user [L] | [Platform workflow](platform-workflow.md) |
| Accounts | Organisations, seats, SSO, member sync, billing | [Pricing and tiers](pricing-and-tiers.md) |

### Notable customers

**Named on the Stainless site** [PR][BLOG]:
- Cloudflare
- Letta
- Lithic
- Modern Treasury
- MUX
- OpenAI
- Replicate
- Turbopuffer
- Weights & Biases

**Anthropic** is described as one of Stainless's oldest and closest partners [BLOG].

**Repos used as evidence.** The research for this wiki read generated SDK repos from OpenAI, Anthropic,
Lithic, Courier, Dodo Payments, Arcade and Gitpod ([raw 02](../99-method/raw/02-sdk-runtime-and-targets.md)).

**Reach.** Stainless estimated that about a quarter of professional developers had used an SDK or docs site
it generated [BLOG].

### Wind-down status (as of 2026-10-28)

- **Announcement.** On **2026-05-18**, Stainless announced it was joining Anthropic [BLOG].
- **Products affected.** All hosted products are being wound down, the SDK generator and the Docs Platform
  included [BLOG][SC].
- **Effective immediately.** New signups, projects and SDKs stopped on that day [BLOG].
- **Ownership.** Customers own the SDKs generated so far and may change them freely [BLOG].
- **Transition page.** Transition help is at `app.stainless.com/transition`, which returned HTTP 522 on
  2026-10-28 [BLOG].
- **No shutdown date.** None has been published for existing projects. Nothing has been announced about
  open-sourcing the generator [BLOG].
- **Docs-site customers** must fork their Astro repo out of `stainless-sdks` and take over CI, hosting and
  the domain [SC].
- **The core migration risk.** Regenerating from OpenAPI alone changes an SDK's public surface. Naming,
  namespaces and pagination decisions live in `stainless.yml`, not in the spec [SC]. This is why stainlex
  reads `stainless.yml` natively ([why now](../00-orientation/why-now.md),
  [F46](../02-spec/f46-stainless-migration.md)).

Full notes: [raw 04](../99-method/raw/04-wind-down-and-prior-art.md) and
[raw 07](../99-method/raw/07-reference-research.md).

<!-- source: 03-stainless-reference/platform-workflow.md -->

## Platform workflow

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page describes the hosted tooling around Stainless's generator:

- the Studio and the `stl` CLI
- the workspace file and the language server
- config branches, preview builds and the GitHub Action
- AI commit messages, config guessing and spec polling

All of it depended on Stainless's hosted service. Stainlex rebuilds each piece to run locally
([P8](../01-principles/principles.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [QS] | https://www.stainless.com/docs/quickstart-studio/ |
| [QC] | https://www.stainless.com/docs/quickstart-cli/ |
| [W] | https://www.stainless.com/docs/reference/workspace/ |
| [LS] | https://www.stainless.com/docs/tools/stainless-language-server/ |
| [B] | https://www.stainless.com/docs/sdks/test/branches/ |
| [PB] | https://www.stainless.com/docs/sdks/test/preview-builds/ |
| [AI] | https://www.stainless.com/docs/sdks/test/ai-commit-messages/ |
| [AB] | https://www.stainless.com/docs/sdks/publish/automate-builds/ |
| [GM] | https://www.stainless.com/docs/tools/github-member-sync/ |
| [L] | https://www.stainless.com/docs/llms.txt (also the API reference index) |
| [A] | https://github.com/stainless-api/upload-openapi-spec-action, as summarised in [raw 03](../99-method/raw/03-platform-and-workflow.md) |
| [CLI] | https://github.com/stainless-api/stainless-api-cli |

---

### Studio

The Studio was Stainless's web editor. Stainlex's equivalent is the self-hosted Studio,
[F43](../02-spec/f43-studio.md).

**Layout.** The Studio has three panes [QS]:
- an SDK preview showing structure, snippets and types;
- an editor for both the OpenAPI spec and `stainless.yml`;
- builds and diagnostics.

**Saving and building.**
- Nothing is saved automatically. "Save & build" (or Cmd+S) saves the changes and starts a build.
- The Studio warns before you leave with unsaved changes [B].
- One build does three things [QS]:
  - pushes to the **config repo**;
  - pushes to the **staging repo**;
  - pushes to the **production repo**, if one is linked.

**Diagnostics.**
- The generator always produces output.
- Clicking a diagnostic opens its details and a suggested fix [QS].
- Codes and severities are listed in the [diagnostics catalogue](diagnostics-catalogue.md).

**What the preview does not show.** Custom code ([repo and release](repo-and-release.md)).

**Settings tab.** Holds per-SDK generator version pinning, an Enterprise feature
([pricing](pricing-and-tiers.md)).

### Config branches

Config branches are covered by [F40](../02-spec/f40-preview-builds-and-ci.md).

**Creating and saving** [B]:
- Create a branch from any source branch, or by typing a new name. A branch typed by name is created from
  `main`.
- Branch status is one of: up to date, unsaved changes, or N builds ahead of `main`.
- The Studio does not show when a branch is behind `main`.

**Sharing and installing** [B]:
- A build of the branch can be downloaded. The build log also gives an install command pointing at a
  `pkg.stainless.com` tarball, which is useful for early-access programmes.
- "Copy branch URL" shares the branch with collaborators.

**Rebase and reset.**
- A branch can be rebased on `main` or reset to it.
- If a rebase conflicts, you clone the config repo and resolve it by hand [B].

**Merge to main.**
- Squash-merges the branch with a Conventional Commit message. The message drives the version bump.
- Merges that do not change the SDK get a placeholder commit message.
- The branch is deleted after the merge [B].

**Custom code on branches.**
- Custom code layers as `codegen/<b>`, then `integrated/<b>`, then `<b>`.
- On merge, branch custom code is copied to the parent branch and conflict resolutions are replayed
  ([repo and release](repo-and-release.md)).

### Preview builds and the GitHub Action

**Requirements.** Preview builds need the spec in a GitHub or GitLab repo, changed through pull or merge
requests [PB].

**Authentication.** Either of [PB]:
- the Stainless GitHub App, over OIDC (`id-token: write`);
- a `STAINLESS_API_KEY` secret. This is required on GitLab.

**Workflow.** The Action is `stainless-api/upload-openapi-spec-action` [A], run from
`.github/workflows/stainless.yml` [PB]. On a PR:
- the head builds on Stainless branch `preview/<head ref>`;
- the base builds on `preview/base/<head ref>`;
- a comment is posted on the PR.

**The PR comment shows** [PB][A]:
- per-target status;
- Studio and code links;
- install instructions;
- SDK diffs (this claim comes from a blog post);
- editable commit messages.

**Release builds.** Release builds reuse the latest preview builds [PB].

| Subaction | Purpose [A] |
|---|---|
| `build` | Build on push. Inputs: `branch` (default `main`), `merge_branch`, `base_revision`/`base_branch`, `guess_config`, `config_path`, `commit_message`, `fail_on`, `documented_spec_path` |
| `preview` | Build a PR's head and base on `preview/…` branches and comment on the PR. Supports `multiple_commit_messages` |
| `merge` | Build from the merged `preview/<ref>` after the PR merges |
| `checkout-pr-ref` | Check out the base or head commit (not available on GitLab) |
| `prepare/combine` | Merge several specs into one |
| `prepare/swagger` | Convert Swagger 2 to OpenAPI 3 |

**Outputs.**
- `outcomes` and `base_outcomes`: JSON keyed by language, each entry with an install URL.
- `documented_spec_path` [A].

**`fail_on`.** One of `never`, `note`, `warning`, `error` or `fatal`. Defaults to `error` [A].

### Other ways to trigger builds

- **Push-based.** A workflow (`stainless-push.yml`) builds on every push to `main`. It needs
  `STAINLESS_PROJECT` and the spec path; the config path is optional, for keeping the config in your own
  repo [AB].
- **Polling.** Stainless fetches a stable spec URL every hour. This is set up in the dashboard under Release,
  then OpenAPI spec sync [AB].
- **Third-party.** A community Dagger module uploads the spec and config [L].

### The `stl` CLI

The CLI was generated by Stainless itself, in Go. The docs label it experimental and warn against using it in
automated scripts [QC]. Stainlex's replacement is the `stainlex` CLI, [F42](../02-spec/f42-stainlex-cli.md).

**Install.** Either of:
- `brew install stainless-api/tap/stl`
- `go install …/stainless-api-cli/cmd/stl@latest` [QC][LS]

| Command | What it does [QC][raw 03] |
|---|---|
| `stl auth login` / `status` | Sign in (SSO also works) and show status |
| `stl init` | Wizard that creates or links a project and writes the workspace file |
| `stl workspace init --project` | Set up a workspace |
| `stl preview [--watch]` | Build from local files and show a TUI with progress, diagnostics and links |
| `stl builds create` | Start a build. Flags: `--branch`, `--project`, `--revision`, `--commit-message`, `--target-commit-messages`, `--enable-ai-commit-messages` |
| `stl skills` | Install an agent skill into `.claude/` or `.agents/` (changelog, 2026-03-17) |

**Global flags.**
- `--api-key` (or `STAINLESS_API_KEY`)
- `--format`, `--transform` (GJSON), `--base-url`, `--debug`

**Resource commands.** Commands mirroring the Stainless API resources are likely (UNCONFIRMED) [L]:
- `projects`, plus `branches` (create, retrieve, list, delete, rebase, reset)
- `configs` (retrieve, guess)
- `builds` (list, create, retrieve, compare), plus build diagnostics and target-output download
- `orgs`, `user`
- a project-level `generate_commit_message`

### Workspace file

The workspace file applies to the CLI and the language server. File locations [W]:
- `.stainless/workspace.json` (recommended)
- `stainless-workspace.json` (legacy)

| Key | Meaning [W] |
|---|---|
| `project` | Stainless project name |
| `openapi_spec` | Path to the spec (JSON or YAML), relative to the workspace file |
| `stainless_config` | Path to `stainless.yml` |
| `targets.<name>.output_path` | Where each target's SDK is written |

**Discovery.**
- Tools walk up the directory tree to find the file.
- With no file, they fall back to `openapi.yml`/`openapi.json` plus a `*.stainless.yml` in the current
  directory [W].
- `stl init` lays the files out under `.stainless/` [QC].

### Language server

Stainlex's equivalent is [F44](../02-spec/f44-language-server.md).

**What it brings.** The Studio's IntelliSense to local editors [LS][raw 03]:
- diagnostics;
- completion;
- go-to-definition and find-references between config and spec;
- quick fixes and "ignore";
- code lenses;
- a live view of the transformed spec.

**Editors** [LS]:
- VS Code, from the marketplace;
- Cursor, through Open VSX;
- Neovim, through the npm package `@stainless-api/stainless-language-server --stdio`, rooted at
  `.stainless/workspace.json`;
- Zed, through an extension that was never published.

**Correction to raw 03.** The npm package is scoped. The unscoped `stainless-language-server` package does not
exist on npm.

**Activation.** It activates when a workspace file exists, and it needs the `stl` CLI [LS].

### AI helpers on the platform

**AI commit messages** [AI]:
- Generated in Conventional Commit form, for example `feat(api): …`.
- With the feature off, the message falls back to `feat(api): api update`.
- Switched on by an organisation-level setting.
- Used in three places:
  - Studio branch builds, pre-filled in the merge dialog;
  - preview builds, where the message can be edited in the PR comment;
  - the CLI, through `--enable-ai-commit-messages`, which cannot preview or edit the message.
- The docs page writes `str builds create`, a typo for `stl`.

**Config guess.** On the first build, an LLM drafts `stainless.yml` from the spec. It is exposed as the API's
`configs.guess` and as the Action's `guess_config` input [L][A]. The spec's `info.contact` and `servers` feed
the guess and are not read again afterwards (config reference example). Stainlex's equivalent is
[F9](../02-spec/f09-config-bootstrap.md).

**`guess_config` input (pinned read, 2026-12-06).** Read from the `build` sub-action's `action.yml`, file `build/action.yml` of
`stainless-api/upload-openapi-spec-action` at commit `60a7f887b8f4e4259edaa829551975a9f8ba217b` (SHA-256
`31845ec8285ffc31d1ab29066ee2f7a4ca0a79d7b7285c26d5768cc37c36fe54`), pinned in
`test/reference/upload-openapi-spec-action-60a7f887/reference.json` and fetched by `pnpm reference:fetch` into
`test/reference/.cache/upload-openapi-spec-action-60a7f887-source/build/action.yml` (git-ignored). The input is
`required: false`, `default: false`. Its description says it updates the existing Stainless config file from the
spec and cannot be combined with `config_path`. The README does not mention the input (it points to `action.yml`),
and the README summary [A] lists it under `build` only, so whether the other sub-actions take it is UNCONFIRMED.
Upstream's wording says it updates an existing config, which differs from
[F40](../02-spec/f40-preview-builds-and-ci.md)'s fallback to `stainlex init`; what upstream does when no config
exists is UNCONFIRMED. An earlier draft of this paragraph quoted the file from a direct page fetch; on 2026-12-06 that
read was replaced by the pinned fetch above, and the bytes matched.

**`branch` and `merge_branch` inputs (pinned read, 2026-12-08).** From the same commit and pin, which now also
includes `merge/action.yml` (SHA-256 `ffc3d68a20d454df24996b7ee04c52473e10eaf4a94d6f906a25926962a09b0d`) and
`src/merge.run.ts` (SHA-256 `e8827a66182887035ec25ccfb52a81f6584efb41a7ab08bcfb6c203f76ab1252`), fetched into
`test/reference/.cache/upload-openapi-spec-action-60a7f887-source/`:
- `build/action.yml` lines 69 to 72: `branch` is the Stainless branch the build is created on, `required: false`,
  `default: main`.
- `merge/action.yml` lines 88 to 93: `merge_branch` is the Stainless branch name that was merged, described as
  matching the preview action's `branch` input, `required: false`, defaulting to `preview/` followed by the pull
  request's head ref.
- `src/merge.run.ts` lines 142 to 144: the merge always builds on the Stainless `main` branch (a code comment says
  so, and the call passes `branch: "main"`) together with `mergeBranch`.

What Stainless does to the SDK repository's branches on that merge is not in these files. Stainlex's reading of
`branch` as a config branch and of `merge_branch` as the branch copied into the parent is
[F40](../02-spec/f40-preview-builds-and-ci.md)'s, UNCONFIRMED.

### Organisation management

- **GitHub member sync.** Full-org sync is a paid feature. Members gain access within about a minute, and
  manual invites are then turned off [GM].
- **Enterprise-only.** Team-to-role mapping, SSO through WorkOS, and SCIM (still in development)
  ([pricing](pricing-and-tiers.md)).

### Open items (UNCONFIRMED)

- The full `stl` resource-command list and its flags.
- Whether the Studio UI exposed the Builds `compare` endpoint.
- The complete list of Action inputs: they were read from the README summary, not `action.yml`.

<!-- source: 03-stainless-reference/pricing-and-tiers.md -->

## Pricing and tiers

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records which Stainless capabilities were free, which were
paid, and which were Enterprise-only. Every one of them is free in stainlex ([P10](../01-principles/principles.md)).

**The pricing is now moot.** Stainless stopped new signups on 2026-05-18 ([overview](overview.md)).

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [PR] | https://www.stainless.com/pricing. Only the Free column renders in the static HTML; paid prices load through JavaScript. |
| [ENT] | https://www.stainless.com/docs/enterprise/ and its 13 sub-pages |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WH] | https://www.stainless.com/docs/sdks/configure/webhooks/ |
| [T] | https://www.stainless.com/docs/sdks/test/generated-tests/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [GM] | https://www.stainless.com/docs/tools/github-member-sync/ |
| [MR] | https://www.stainless.com/docs/mcp/remote/ |
| [WEB] | A web-search summary of the live pricing page, plus third-party listings (Fern, G2, toolradar and others). Weak evidence. |

### Plans

**Plan names.** The pricing page lists **Free**, **Starter**, **Pro** and **Enterprise** [PR]. Its FAQ also
mentions a **Business** plan, which may be an older name [PR].

**What counts as a generator.** A single SDK, docs site or MCP server [PR].

**How SDKs are counted.** Only SDKs published to the customer's own GitHub org count. Iterating in staging
is free [PR].

| Plan | Price | Confirmed limits |
|---|---|---|
| Free | $0 [PR] | Up to 5 generators. 5 seats. At most 25 endpoints. 100 CI preview builds a month, capped at 25 a day. Custom code in "limited files only". Email support. Standard terms [PR]. |
| Starter | **UNCONFIRMED:** $79 per generator per month [WEB]. Older third-party figures: $250 per SDK, or about $99 | Free for qualifying non-commercial open-source projects [PR]. Endpoint overage is billed per SDK per endpoint [WEB]. |
| Pro | **UNCONFIRMED:** $499 per generator per month [WEB]. One third-party figure: about $800 | — |
| Business | UNCONFIRMED | Pay by purchase order or invoice. SOC2 report available on request [PR, FAQ]. |
| Enterprise | Custom | Everything under [ENT]. |

**Billing and cancellation** [PR].
- Billing is monthly or annual, by card or ACH.
- On cancellation the customer keeps the SDK code, which is Apache-2.0, but receives no further updates.
- On-premise deployment of the generator was not offered.

### Capability by tier

In the tier column, "Paid" means the docs say "a paid feature" without naming the tier.

| Capability | Stainless tier | Evidence | stainlex: free (P10) |
|---|---|---|---|
| SDK generation, all GA languages | Free (within the limits above) | [PR] | ✔ free (P10) |
| More than 25 endpoints, more than 5 generators, more seats | Paid | [PR] | ✔ free (P10) |
| Preview builds beyond 100 a month or 25 a day | Paid | [PR] | ✔ free (P10): runs in your own CI |
| Private SDKs | Early access, free while in early access | [PR] | ✔ free (P10) |
| Custom code beyond "limited files" | Paid | [PR] | ✔ free (P10) |
| Removing "powered by Stainless" (`readme.include_stainless_attribution: false`) | Paid | [R][PR] | ✔ free (P10) |
| OAuth 2.0 (client credentials, plus authorization-code guidance) | Paid | [C] | ✔ free (P10) |
| Webhook unwrap and verification | Paid | [WH] | ✔ free (P10) |
| SSE streaming | Paid | [ST] | ✔ free (P10) |
| "Webhooks, streaming, and async" row on the pricing page | Plan-dependent; tier UNCONFIRMED | [PR] | ✔ free (P10) |
| Mock-server endpoint tests | Paid | [T] | ✔ free (P10) |
| GitHub member sync (full org) | Paid | [GM] | ✔ free (P10): not applicable, no hosted org |
| Hosted remote MCP (`*.stlmcp.com`) | Paid, since deprecated | [MR] | ✔ free (P10): self-hosted |
| Docs features: custom domain, AI Markdown, custom JS/CSS, component library, Git source of truth, AI chat, password-protected docs | Plan-dependent; tier per feature UNCONFIRMED | [PR] | ✔ free (P10) |
| Breaking-change detection (`codeflow.detect_breaking_changes`) | Enterprise | [ENT][R] | ✔ free (P10) |
| Generator version pinning | Enterprise | [ENT] | ✔ free (P10) |
| Code owners (`codeflow.code_owners`) | Enterprise | [ENT] | ✔ free (P10) |
| AI helpers (stream accumulators, structured output, tool-call helpers) | Enterprise | [ENT] | ✔ free (P10): scope set by [F21](../02-spec/f21-typescript.md) and the other target features |
| Advanced release management (commit messages, annotated release PRs, publish on approval) | Enterprise | [ENT] | ✔ free (P10): automation only, no managed service |
| GitHub team sync, SSO (WorkOS), SCIM (in development), audit logs | Enterprise | [ENT] | ✔ free (P10): not applicable, no hosted accounts |
| Issue triage, account manager and SLAs, premium support, white-glove onboarding, migration support | Enterprise services | [ENT] | ✔ free (P10): community support only, no paid services |

### Notes

- **Why tiering mattered.** It shaped which configs customers actually wrote. For example, only paid
  customers could set `include_stainless_attribution: false` or use `webhook_unwrap`. Stainlex must still
  accept all of these keys ([P1](../01-principles/principles.md)).
- **Exact Starter and Pro prices are still UNCONFIRMED.** The static page does not render them. Wayback
  copies of `/pricing` from before 2026-05-18 may resolve this.

<!-- source: 03-stainless-reference/python-output-observed-v1-2.md -->

## Python output observed (v1, continued)

This page continues [Python output observed (v1)](python-output-observed-v1.md), which holds the sources (keys A, I and
O), the citation form, the banner rule, the drift table and the UNCONFIRMED list. Topics here are 6 to 14. The same
conventions apply: behaviour is paraphrased, short identifiers are quoted, and a path that does not start with
`scripts/`, `tests/`, `.github/` or `bin/` is under `src/<pkg>/`. Files with no banner are tier 2 (fixed runtime) or tier 3
(customer code), as defined in part 1.

### 6. Resources

**Class names.** Each resource has a sync class and an async twin. Whether the class name carries a `Resource` suffix
is per SDK. The newer stock output (I, O) uses `EmbeddingsResource` and `AsyncEmbeddingsResource`
(`I resources/embeddings.py:27,120@12b6674`) and four wrapper classes with the suffix kept
(`EmbeddingsResourceWithRawResponse` and so on). A's older naming has `Completions`, `CompletionsWithRawResponse` and
`CompletionsWithStreamingResponse` (`A resources/completions.py:28,812-845@40155da`). The module's `__all__` lists the
sync and async class.

**Class body.**

- `with_raw_response` and `with_streaming_response` are cached properties with docstrings that point at README
  anchors (`I resources/embeddings.py:29@12b6674`). Sub-resources are cached properties that build the child from the client
  (`A resources/messages/messages.py:79-81@40155da`).
- A method takes positional path params first (typed `str`), then a bare `*`, then body and query params as keyword-only
  arguments. An optional param is `T | Omit = omit`, and a nullable optional is `Optional[T] | Omit = omit`. The fixed tail
  is `extra_headers`, `extra_query`, `extra_body` and `timeout` (default `not_given`), after a comment saying they are for
  extra parameters (`I resources/embeddings.py:57@12b6674`). The docstring has a summary, the spec description, an `Args:`
  entry per parameter (spec descriptions re-indented) and a fixed line for each tail argument (`:93`).
- Path params are guarded by a non-empty check that raises `ValueError` with a fixed message, then passed to
  `path_template("/v1/models/{model_id}", model_id=model_id)` (`A resources/models.py:82@40155da`,
  `O resources/agency.py:67-69@b90fe1f`). The Python argument is the snake case of the path name (`{agencyID}` becomes
  `agency_id`), and the generated test asserts the exact message (`O tests/api_resources/test_agency.py:52-56@b90fe1f`).
  I, from the earlier vintage, has no `path_template` (part 1, drift row 3).
- A call is `self._post(path, body=maybe_transform({...}, ParamsType), options=make_request_options(...), cast_to=Model)`.
  A GET with query params passes `query=maybe_transform(...)` inside `make_request_options`. The verbs are bound in the
  resource base class (`A _resource.py:17@40155da`), and the async base adds `_sleep` through `anyio`.
- A overrides methods with extra headers (`anthropic-beta`, `Accept`) and a longer non-streaming timeout when the client
  still has the default (`A resources/completions.py:387@40155da`). These are customer settings.

**Wrapper classes.** Each wrapper stores the resource and assigns every method through `to_raw_response_wrapper(...)` or
`to_streamed_response_wrapper(...)` (async: `async_to_*`). The evidence for stock output is I and O: their wrappers come from
`_response`, return `APIResponse` and set the raw header to `raw` (`I _response.py:735-743@12b6674`, `O _response.py:740-748@b90fe1f`). A
instead uses `_legacy_response.to_raw_response_wrapper` (`A _legacy_response.py:378-386@40155da`), which returns
`LegacyAPIResponse` and sets `true`. `_legacy_response` exists only in A, so it is A-only and custom, not output to copy. The streamed form sets the header
to `stream` (`I _response.py:653@12b6674`, `O _response.py:658@b90fe1f`, `A _response.py:698@40155da`) and the binary forms also set the cast-override header
(`I :699`, `O :704`, `A :744`). `APIResponse` (`I :270`, `O :275`, `A :301`) has `parse(to=...)`, `read`, `text`, `json`, `iter_bytes`,
`iter_text`, `iter_lines` and `request_id` (that method list was read in A only).
`StreamedBinaryAPIResponse` (`I :523`, `O :528`) and `ResponseContextManager` (`I :597`, `O :602`) back `with_streaming_response`. Tests rely on
the raw object having `.is_closed`, `.http_request.headers` and `.parse()`.

### 7. Streaming (settled)

**Question.** Does `stream=True` get its own method or an overload? **Answer: one method with three `@overload`
signatures and an implementation, in the sync class and again in the async class. There is no separate method.**
This is read in A's `resources/completions.py`:

| Piece | Lines (`@40155da`) |
|---|---|
| Overload 1, `stream: Literal[False] \| Omit = omit`, returns `Completion` | 48 |
| Overload 2, `stream: Literal[True]` with no default, placed after the required params, returns `Stream[Completion]` | 154 |
| Overload 3, `stream: bool`, returns the union of both | 260 |
| Implementation, decorated `@required_args` with two accepted argument sets (the second adds `stream`) | 366 |
| Async twin, with `AsyncStream` | 440, 546, 652, 758 |

The implementation picks the params type at run time (the streaming type when `stream` is true, else the
non-streaming one) and passes `stream_cls=Stream[Completion]` to `_post`. The same shape is at
`A resources/messages/messages.py:103,385,667,949@40155da`. A's `messages.stream()` (`:1031`) is a hand-written helper
over `lib/streaming/_messages.py`, so it is tier 3 and not how generated `stream=True` works.

**`_streaming.py`** (tier 2, 448 lines in A). `Stream[_T]` and `AsyncStream[_T]` are generic classes. The constructor takes
the cast type, the response and the client. Both the sync and the async class also take an optional `options` in A and O
(`A _streaming.py:52-58,171-177@40155da`, `O _streaming.py:29-35,94-100@b90fe1f`), and neither does in I (`I _streaming.py:28,91@12b6674`). The class has `__iter__`, `__next__`, `__enter__`, `__exit__` and
`close()` (async: `__aiter__`, `__anext__`, `await close()`). The `__stream__` generator closes the response in a `finally`
block. A wraps both classes in a metaclass (`A _streaming.py:24,45@40155da`), which is customer code. `ServerSentEvent` has
`event`, `id`, `retry`, `data` and `json()`. `SSEDecoder` splits chunks on blank lines, handles `data`, `event`, `id` and
`retry`, and ignores unknown fields. The file's first line says it was initially copied from `httpx-sse` (`A _streaming.py:1@40155da`).

**What the stock loop does.** It yields `process_data(data=sse.json(), ...)` for each event, and nothing else: it does
not special-case a `[DONE]` marker or event names (`I _streaming.py:50-62@12b6674`). A's loop is different: it parses a
`completion` event as is, adds a `type` from the event name for the message and content-block events when the data lacks
one (`A _streaming.py:89-100@40155da`), skips `ping` (`:102`), and raises through `_make_status_error` on `error`
(`:105-114`). Whether that dispatch is generator configuration or a retained patch is UNCONFIRMED.

**JSONL.** `_decoders/jsonl.py` (A only, 123 lines, no banner) has `JSONLDecoder[_T]` and `AsyncJSONLDecoder[_T]`
(`A _decoders/jsonl.py:13,70@40155da`), which read lines and call `json.loads` (`:50`). A method uses it as
`cast_to=JSONLDecoder[Model]` with streaming on (`A resources/beta/messages/batches.py:363,413@40155da`). Because the file has no banner and exists in one SDK, what
triggers it is UNCONFIRMED. *Task 437: stainlex keys it on `jsonl` streaming ([F22](../02-spec/f22-python-status.md)).*

### 8. Pagination

Only A has `pagination.py` (200 lines, bannered). Page classes come in sync and async pairs, named by scheme:
`SyncPage`, `SyncTokenPage` and `SyncPageCursor`, and their `Async` twins (`A pagination.py:13,50,87,116,145,174@40155da`).

| Scheme | Fields besides `data` | Next-page params |
|---|---|---|
| Id-based (`SyncPage`) | `has_more`, `first_id`, `last_id` | `after_id=last_id`, or `before_id=first_id` when the request had `before_id` (`:35-47`) |
| Token (`SyncTokenPage`) | `has_more`, `next_page` | `page_token` (`:108-113`) |
| Cursor (`SyncPageCursor`) | `has_more`, `next_page` | `page` (`:166`) |

Each class extends `BaseSyncPage[_T]`, `BasePage[_T]` and `Generic[_T]`, and overrides `_get_page_items`, `has_next_page`
(false when `has_more` is false) and `next_page_info`, which returns a `PageInfo`. The base classes live in
`_base_client.py`: `BaseSyncPage.__iter__` walks all items through `iter_pages()`, and `get_next_page()` raises
`RuntimeError` when there is none. A list method returns `SyncPage[Model]` and calls `self._get_api_list(path,
page=SyncPage[Model], options=..., model=Model)` (`A resources/models.py:89,134@40155da`).

**The async signature is now read.** The async list method is a plain `def`, not `async def`, and returns
`AsyncPaginator[ModelInfo, AsyncPage[ModelInfo]]` (`A resources/models.py:220-233@40155da`). `AsyncPaginator`
(`A _base_client.py:284@40155da`) is awaitable (`__await__`, `:297`) and its page classes iterate with `async for` (`:313,339`). The class names follow the configured
scheme name. Offset and limit pages are not observed, so they are UNCONFIRMED.

### 9. Errors

**Hierarchy** (`_exceptions.py`, bannered, 140 lines in A). `<Pkg>Error(Exception)` is the root
(`I _exceptions.py:21@12b6674`). Under it, `APIError` (`message`, `request`, `body`) has `APIResponseValidationError`
(`response`, `status_code`), `APIStatusError` (`response`, `status_code`) and `APIConnectionError` (default message
`"Connection error."`), and `APITimeoutError` extends the connection error. The status subclasses are `BadRequestError` (400),
`AuthenticationError` (401), `PermissionDeniedError` (403), `NotFoundError` (404), `ConflictError` (409),
`UnprocessableEntityError` (422), `RateLimitError` (429) and `InternalServerError` (no fixed code)
(`I _exceptions.py:79-107@12b6674`). Each fixes `status_code` as a `Literal` with a pyright ignore comment
(`A _exceptions.py:96@40155da`).

**Mapper.** The stock mapper covers 400, 401, 403, 404, 409, 422, 429 and 500 or more, and falls through to
`APIStatusError` (`I _client.py:209-237@12b6674`). A adds customer subclasses `RequestTooLargeError`,
`ServiceUnavailableError`, `OverloadedError` and `DeadlineExceededError` (`A _exceptions.py:115-135@40155da`). Its mapper
selects 413 and 529 but sends 503 and 504 to `InternalServerError` (`A _client.py:276-288@40155da`), so two of the four
classes are never chosen. Whether that is intended is UNCONFIRMED.

**Message.** The body is parsed as JSON when possible. The message is `Error code: <status> - <body>`, or the text, or just
`Error code: <status>` (`A _base_client.py:418-427@40155da`).

**Exports.** All of these are re-exported from the package `__init__`, whose last loop rewrites `__module__` to the package
name (`I __init__.py:81-89@12b6674`).

### 10. Uploads, webhooks, websockets

**Uploads.** `_files.py` (tier 2, 123 lines in A) has the file-input checks, `to_httpx_files` and `async_to_httpx_files`
(a `PathLike` is read into bytes, async through `anyio.Path`), and `read_file_content`. O adds `deepcopy_with_paths`
(`O _files.py:128@b90fe1f`). `_utils/_utils.py` has `extract_files` (`:37`), `deepcopy_minimal` (`:179`) and `file_from_path`
(`:366`, all `@40155da`), where `<array>` marks list traversal in a path.

A generated upload method copies the body, extracts files by path, sets `Content-Type` to a multipart placeholder (httpx
writes the real boundary), and posts with `files=` (`A resources/beta/files.py:324-328@40155da`). The params type has
`file: Required[FileTypes]`. Multipart arrays use the client's query formatter (`A _base_client.py:598@40155da`). A raw
binary body is sent as `content=` with `BinaryTypes`.

**Webhooks.** None of the three repositories has webhook code or a `standardwebhooks` dependency. UNCONFIRMED in full: a
fourth reference is needed.

**Websockets.** None of the three has websocket code (a case-insensitive search found nothing). UNCONFIRMED.

### 11. Query serialisation (`_qs.py`, tier 2)

`Querystring` defaults to `array_format="repeat"` and `nested_format="brackets"` (`A _qs.py:23-31@40155da`). The array
formats are `comma`, `repeat`, `indices` and `brackets`, and the nested formats are `dots` and `brackets`. A mapping becomes
`key[sub]` or `key.sub`. A list becomes `k=a,b` (comma, `None` dropped), `k=a&k=b` (repeat), `k[0]=a` (indices) or
`k[]=a` (brackets). Booleans are `true` and `false`, and `None` and empty strings give no pair. `stringify`,
`stringify_items` and `parse` exist (`I _qs.py:36,55@12b6674`), and a call can override both formats. **Drift:** I raises
`NotImplementedError` for `indices` (`I _qs.py:103-104@12b6674`), while A and O implement it, so `indices` belongs to the newer vintage.

The choice is per API and is mirrored into the mock script. A uses `comma` for arrays (`A _client.py:152-153@40155da`)
and starts Steady with matching validator flags for comma arrays and bracket objects (`A scripts/mock:27@40155da`). O
uses `repeat` arrays (`O scripts/mock:35@b90fe1f`). This contradicts the docs' stated comma default, as the design noted,
so the default needs a per-language ruling in W3.

### 12. Tests

**Style.** pytest with pytest-asyncio (`asyncio_mode=auto`), respx for transport tests, `dirty-equals`, `time-machine` and
xdist. A collection hook adds the asyncio marker. `conftest.py` reads `TEST_API_BASE_URL` (default
`http://127.0.0.1:4010`), uses a fixed fake key, and gives a session-scoped `client` fixture with a `strict` flag and an
`async_client` fixture parametrised by a flag or `{"http_client": "aiohttp"}` (`I tests/conftest.py:46-76@12b6674`). It skips
aiohttp with respx (`:32-43`). A's conftest adds `inline_snapshot` and `http_snapshot` fixtures (`A tests/conftest.py:11-14@40155da`),
which are customer code.

**Resource tests** (bannered, `tests/api_resources/`). A class `Test<Resource>` uses `parametrize` over strict and loose
clients (`I tests/api_resources/test_embeddings.py:18@12b6674`). Each method gets four tests: `test_method_<m>`,
`test_method_<m>_with_all_params`, `test_raw_response_<m>` (asserts `is_closed`, the `X-Stainless-Lang: python` header and
a typed `parse()`, `:49-50`) and `test_streaming_response_<m>` (a context manager, not closed inside and closed after). A
`test_path_params_<m>` is added when there are path params. The async class adds an `aiohttp` id. Example values come from
the spec's examples. I's tests carry a skip marker saying Prism tests are disabled (`:20`), and O and A omit it. Why the marker is
emitted for I is UNCONFIRMED (I's mock was Prism). `assert_matches_type` is in `tests/utils.py` (`I tests/utils.py:49@12b6674`).

**`test_client.py`** (no banner) is large boilerplate. The size (roughly 1000 lines per class) was carried from the recon and not re-read: unverified. It covers copy
semantics, default headers and query, timeouts, retries (`test_retries_taken` at `I tests/test_client.py:878@12b6674`, then
`test_omit_retry_count_header` and `test_overwrite_retry_count_header`), retry-after parsing, base URL slashes, extra
JSON, headers and query, multipart arrays, binary upload, union responses, proxy environment, redirects and the context
manager.

**Mock server.** Prism in I, Steady in A and O. Steady is launched on `127.0.0.1:4010`, its health path is
`/_x-steady/health`, and the daemon waits up to 30 s (`A scripts/mock:32@40155da`). The spec URL comes from `.stats.yml`.
`scripts/test` starts the mock unless `TEST_API_BASE_URL` is set or one is already running.

### 13. Scripts and CI

- `scripts/bootstrap`: an optional `brew bundle` on macOS (the Brewfile has one line, for `uv` or `rye`). Then `uv python
  install` and `uv sync --all-extras` plus an `uv export` of `requirements-dev.lock` (A, `A scripts/bootstrap:23@40155da`), or
  `rye config --set-bool behavior.use-uv=true` and `rye sync --all-features` (`I scripts/bootstrap:25-27@12b6674`).
- `scripts/format`: `ruff format`, `ruff check --fix .`, `ruff format` again, then a docs formatter over `README.md` and
  every `api.md` (`A scripts/format:8-14@40155da`).
- `scripts/lint`: ruff, then pyright, then mypy, then an import check of the package. Both type checkers run.
- `scripts/test`: sets `DEFER_PYDANTIC_BUILD=false` (`A scripts/test:55@40155da`). In A, when `UV_PYTHON` is unset it
  runs the suite for the minimum and maximum Python (`:59-60`), each under Pydantic v2 and v1, and skips v1 on the
  maximum (`:67-69`). The Rye repos run pytest, then the nox Pydantic v1 session.
- CI (`ci.yml`): runs on push to all branches except the generated-branch patterns, and on pull requests. Jobs are
  `lint`, `build` and `test`, each with a 10 minute timeout (`A .github/workflows/ci.yml:19,39,79@40155da`). The runner is a
  `depot` machine for the Stainless-owned mirror repository and `ubuntu-latest` otherwise (`:21`). The build job uploads an
  artifact only on that mirror (`:76`). **There is no Python-version matrix in CI**: version and Pydantic coverage live in
  `scripts/test`. The mirror and upload steps are hosted-Stainless plumbing and must not be emitted by stainlex (P8).
- Release: A's `create-releases.yml` triggers release-please daily at 05:00 UTC and on push (`:4,19`), then runs
  `bin/publish-pypi`. I has no such workflow. O has its own `release-please` workflow. `release-doctor.yml` runs
  `bin/check-release-environment`, which requires a Stainless key and a PyPI token secret (`A bin/check-release-environment:5-9@40155da`).
  The Stainless key is hosted-service plumbing, to be dropped. A alone has `detect-breaking-changes` and `claude.yml`.

### 14. README and api.md

**`api.md`** (bannered, generated). A `# Shared Types` block first, then one `# <Resource>` heading per top-level
resource and `##` for nested ones (`O api.md:1-27@b90fe1f`). Under each: `Types:` with a fenced Python import of the
models, then `Methods:` with a raw HTML `<code>` line per method that links the method source and the return type. Path
placeholders keep the spec's names (`{agencyID}`) while the Python argument is `agency_id`. Paginated returns show the
page class. How a streaming method is rendered was not inspected, so it is UNCONFIRMED.

**README, stock form** (`O README.md` headings, `@b90fe1f`; O's heading lines were re-read, the claims about I's and A's READMEs were carried from the recon and are unverified). Title, badges, Documentation (line 14), Installation, Usage,
Async usage (45), With aiohttp (68), Using types (99), Handling errors (108), Retries (149), Timeouts (170), Advanced (197:
Logging, how to tell `None` from missing, raw response data, custom requests, HTTP client configuration, managing HTTP
resources), Versioning (334), Determining the installed version, Requirements (357) and Contributing (361). Pagination and
file-upload sections appear only when the API has them (I has no pagination section), and a nested-params section
appears in I. A's README is a short customer page (installation, getting started, requirements, contributing, licence),
since A's docs live elsewhere. The stock timeout text says one minute, and A's constant is ten, so the template reads the
constant (`A _constants.py:8@40155da`).

---

### 15. Addendum, 2026-11-10: webhooks, WebSockets and environments from openai-python (task 311)

Topic 10 says none of A, I and O has webhook or WebSocket code, and topic 3 says no `environments` mapping exists. This
section adds a fourth, **surface-only** reference, openai-python (key **P**), per
[D103](../06-decisions/decision-log-phase-2.md) item 1 and the [reference SDK list](reference-sdks-v1.md). It claims no
output parity. P is heavily customised, so each construct below is admitted only through the provenance rule (M4 design
§3.4 and its 2026-11-10 note). Short identifiers are quoted and behaviour is paraphrased. Cites are `path:line@sha7` under
`src/openai/`. Reads were pinned, read-only, over the GitHub contents API.

**Pins.** `03b3ec4` is v2.54.0 (2026-08-11). `5e36cd3` is v2.53.0 (2026-08-03). `a825874` is v1.99.1.

#### 15.1 Why two release pins: the banner change

Every generated file this section needs carries, in v2.54.0, a banner naming **Castiron**, not Stainless
(`resources/webhooks/webhooks.py:1@03b3ec4`, `_client.py:1@03b3ec4`, `types/webhooks/__init__.py:1@03b3ec4`). Read
literally, the rule rejects them. A human PR dated 2026-08-10 (`ea17fda`, "update generated-file header attribution to
Castiron") rewrote the header line only. A diff of `webhooks.py`, `_client.py` and `types/webhooks/unwrap_webhook_event.py`
between `5e36cd3` and `03b3ec4` shows line 1 as the **only** difference. v2.53.0 is a release before the 2026-08-12 switch
and its files carry the Stainless banner (`resources/webhooks/webhooks.py:1@5e36cd3`). So:

- Webhook and client constructs are cited at **`5e36cd3`**, where banner and release both pass. The webhook module body is
  also identical, apart from relative import depth, in v1.99.1 (`resources/webhooks.py@a825874`, Stainless banner), so it has
  been stable since the feature arrived.
- The WebSocket file is cited at **`5e36cd3`** too: its banner is Stainless at both pins
  (`resources/beta/realtime/realtime.py:1@5e36cd3`), and the whole file is identical at `03b3ec4` (ON-66 sweep, task 439).
- **UNCONFIRMED:** whether Castiron emits the same output as Stainless for new input. Nothing here is evidence about
  Castiron.

#### 15.2 Webhooks (`unwrap` and `verify_signature`)

Provenance: `resources/webhooks/webhooks.py` is bannered. The history of both its old path (`resources/webhooks.py`) and its
new one lists only `stainless-app[bot]` commits (`156d518`, `18e0b36`) apart from the header PR. The path moved in `156d518`,
so the listing may stop short of the file's first commit. **Counts as evidence, with that caveat.** `get_required_header` is
a bannerless tier 2 helper whose body is **identical** in isaacus (`_utils/_utils.py:372@12b6674`), OneBusAway (`:384@b90fe1f`)
and P (`_utils/_utils.py:388@5e36cd3`), so it counts under the carry-over rule.

**Surface** (`resources/webhooks/webhooks.py@5e36cd3`):

- `Webhooks(SyncAPIResource)` and `AsyncWebhooks(AsyncAPIResource)` hold two methods each, `unwrap` (`:23`, `:119`) and
  `verify_signature` (`:44`, `:141`). The client exposes them as a cached property `webhooks` that imports the resource
  inside the method (`_client.py:365-368@5e36cd3`, async `:971`). Every method is a plain `def`, even on the async class,
  because nothing does I/O.
- `unwrap(payload, headers, *, secret=None)` takes `str | bytes` and `HeadersLike`. It falls back to the client's
  `webhook_secret`, calls `verify_signature`, then builds the event with `construct_type` (no validation) from
  `json.loads` and returns the `UnwrapWebhookEvent` alias (`:23-42`). The async twin decodes bytes first (`:132`).
- `verify_signature(payload, headers, *, secret=None, tolerance=300)` returns `None` and raises on failure (`:44-115`).
  Order of checks: secret fallback; a plain `ValueError` naming the env var, the client argument and the call argument when
  no secret exists (`:63-67`); three required headers `webhook-signature`, `webhook-timestamp` and `webhook-id` (`:69-71`);
  an integer timestamp; a replay window in both directions, "too old" and "too new" (`:79-85`); the signature header split
  on spaces with a leading `v1,` stripped and unprefixed values kept (`:90-95`); a secret starting `whsec_` is
  base64-decoded and any other secret is used as UTF-8 bytes (`:98-101`); the signed text is `<id>.<timestamp>.<body>`;
  HMAC-SHA256, base64, compared with `hmac.compare_digest` against **any** listed signature (`:106-115`).
- The failure type is `InvalidWebhookSignatureError(ValueError)` (`_exceptions.py:190@5e36cd3`, bannered). It is not a
  subclass of the package's API error. A bad timestamp, a stale timestamp and a mismatch all raise it. Messages are fixed
  strings.
- **Config.** `webhook_secret` defaults to `None`, then reads `OPENAI_WEBHOOK_SECRET` (`_client.py:136,243-245@5e36cd3`), and
  `copy()` carries it (`:663`). The same lines exist, bannered, in v1.99.1 (`_client.py:98,143-145@a825874`). The name
  follows the `<PKG>_API_KEY` pattern of topic 3. Whether the variable name is configurable is UNCONFIRMED.
- **Event type** (`types/webhooks/unwrap_webhook_event.py@5e36cd3`, bannered): `Annotated[Union[...],
  PropertyInfo(discriminator="type")]` over 16 per-event models, one file each under `types/webhooks/`, re-exported from
  the package `__init__`. Union members are in alphabetical order.
- **No extra.** The signature check is hand-written with the standard library, and `pyproject.toml` has no
  `standardwebhooks` dependency or extra. Its only extra is `realtime` (`pyproject.toml:54@5e36cd3`). F22 describes a webhooks
  extra seen in lithic-python, so a stock SDK may or may not carry one: UNCONFIRMED, and P is evidence for "no extra".

**No evidence** for: the config keys that name the unwrap and verify methods; the output when the spec declares no
webhooks; header names other than the trio above, which are OpenAI's and not necessarily Stainless's default; a verify-only
method without `unwrap`.

#### 15.3 WebSockets (the Realtime connection)

Provenance: `resources/beta/realtime/realtime.py` has the Stainless banner at v2.54.0. Line-level check (R4): the file's
first commit is `5fdba48` (2024-12-17, `stainless-app[bot]`, "add Realtime API support"). Three later edits are **human**
and do not count: the Azure branch (`5481c2e`, `c98d740`), the callable `api_key` refresh (`25d16be`) and the HTTPX2 URL
helper (`e1925e9`, 2026-07-21). A diff of the file at `0843a11` (bot) against `5e36cd3` (identical to `03b3ec4`) shows only the two
`_refresh_api_key` calls and `normalize_httpx_url` in place of `httpx.URL`, so everything below is bot-era output.
`resources/realtime/realtime.py` (the GA file) is Castiron-bannered at v2.54.0 and was not read at a pre-switch pin, so it
is not used. `lib/_realtime.py` has no banner and exists only in P: **no evidence**. The connection-options TypedDict is
also Castiron-bannered, so only the option names that the bannered file passes through are noted.

**Shape** (`resources/beta/realtime/realtime.py@5e36cd3`). Line cites for entering, URL and headers are the async manager;
the sync manager mirrors it from `:526`.

- **Entry point.** `Realtime.connect(*, model, extra_query={}, extra_headers={}, websocket_connection_options={})`
  (`:94-120`) is a plain `def` that returns a **connection manager** and does not connect. Async twin at `:150`. `connect`
  belongs to a resource class, not to the client.
- **Manager** (`RealtimeConnectionManager` `:490`, `AsyncRealtimeConnectionManager` `:307`): holds the client, the three
  arguments and the model. It is a context manager (`__enter__`/`__exit__`, async `__aenter__`/`__aexit__`), and
  `enter = __enter__` (`:578`) is the form without `with`. The docstring warns the caller to call `.close()` in that form.
  Entering imports the third-party `websockets` library lazily and, when the import fails, raises the package's base error
  telling the user to install the `realtime` extra (`:343-358`).
- **URL.** Base is the client's `websocket_base_url` when set, otherwise the HTTP base URL with its scheme changed to `wss`.
  `/realtime` is then appended to the trimmed path (`_prepare_url`, `:397-404`). The query is the base URL's own query, then
  `model`, then `extra_query` (`:365-373`).
- **Headers.** The client's auth headers plus a fixed beta header (`OpenAI-Beta: realtime=v1`), merged under the caller's
  `extra_headers`, and the client's user agent as `user_agent_header`. `websocket_connection_options` is spread last into
  the `connect` call (`:381-391`). No 401 replay or retry appears, which matches the design's "no source" for it.
- **Connection** (`RealtimeConnection` `:413`, async `:230`): iteration loops `recv` until a clean close (`:252-263`).
  `recv()` parses and `recv_bytes()` returns raw bytes (`:265-283`). `send(event)` takes a model or a TypedDict: a model
  goes through `to_json` with API names and without defaults, a TypedDict through the transform helper and `json.dumps`
  (`:285-291`). `close(*, code=1000, reason="")` (`:293`). `parse_event(data)` builds the event union with
  `construct_type_unchecked`, so nothing is validated (`:296-305`).
- **Event helpers.** The connection carries one attribute per client-event family (`session`, `response`,
  `input_audio_buffer`, `conversation` with an `item` sub-resource, `output_audio_buffer`, `transcription_session`). Each
  is a small class whose methods wrap `send` with a typed event (`:601-843`), and an optional `event_id` is
  `str | NotGiven`. Sync and async variants are separate classes. Event types are `RealtimeClientEvent` and
  `RealtimeServerEvent` plus `Param` forms under `types/beta/realtime/`.
- **Extra.** `realtime = ["websockets >= 13, < 16"]` (`pyproject.toml:54@5e36cd3`), named after the feature.
- **Model is a query parameter**, not a path parameter, so this gives no evidence for `webSocketPathParameter` (design §3.4
  keeps that row re-owned).

**No evidence** for: how a WebSocket method is named when it is generated from a spec outside this one `beta` resource;
reconnect, ping or backoff (the file has none); how several WebSocket endpoints in one SDK are named; what the
`websockets_extra_name` option changes beyond the extra's name (UNCONFIRMED).

#### 15.4 Multiple environments

P has **no `environments` mapping and no `environment=` constructor argument**. `OpenAI.__init__` takes `base_url` and
`websocket_base_url`. The base URL resolves from a provider-runtime override (a customer feature), then `base_url`, then
`OPENAI_BASE_URL`, then the literal production URL (`_client.py:249-254@5e36cd3`). `websocket_base_url` is stored as given
(`:247`), and `copy()` takes both (`:660-664`). The same three-step fallback, without the provider branch, is bannered in
v1.99.1 (`_client.py:149-152@a825874`). This is the single-environment shape already seen in A, I and O (topic 3). One
addition: a WebSocket base URL is a **second, independent override** beside the HTTP one, and only the WebSocket manager
reads it.

**No evidence** for named environments: an `environments:` setting, an `environment=` argument, a per-environment env
var, a default environment, or an error for an unknown environment name. Topic 3's "no `environments` mapping appears in any
repo" now holds for four repositories.

#### 15.5 What this settles

| Item | After this addendum |
|---|---|
| Webhook `unwrap` and `verify_signature` | Found in P (surface only): hand-written HMAC check, `ValueError` subclass, no extra. Config keys and naming: no evidence |
| WebSocket client | Found in P at the Stainless-bannered beta file, bot-era lines: manager, connection, per-family event helpers |
| Named environments | No evidence in four repositories |
| Castiron-era output | Not read. UNCONFIRMED |

UNCONFIRMED item 4 (topics 3 and 10) is narrowed: webhooks and WebSockets now have one surface reference each, and named
`environments` still has none.

### Update, 2026-11-10: runtime lines read for the Python skeleton (task 325)

These lines were read at the pinned SHAs for the M4 walking skeleton. Each is bannerless runtime (tier 2), so it counts
only because I and O agree.

- **Default `Accept` header.** The base client's default headers send `Accept: application/json`, beside a JSON
  content type (`I _base_client.py:670@12b6674`, `O _base_client.py:674@b90fe1f`).
- **Redirects followed.** The default httpx clients set `follow_redirects` to true unless the caller does
  (`I _base_client.py:814@12b6674`, `O _base_client.py:818@b90fe1f`). This corrects topic 4, which cited A alone.
- **Status error message.** Built from the response text (`I _base_client.py:413-422@12b6674`, the same lines in O):
  `Error code: <status> - <parsed body>` when the text parses as JSON, else the text, else `Error code: <status>`. The
  error's body is the parsed JSON or the text. This refines topic 9, which cited A alone.
- **Connection error messages.** `APIConnectionError` defaults to `Connection error.`, and `APITimeoutError` passes
  `Request timed out.` (`I _exceptions.py:70,76@12b6674`, `O _exceptions.py:70,76@b90fe1f`; bannered).
- **Runtime text reused as it is (2026-11-11).** The `NotGiven` and `Omit` docstrings (`I _types.py:128-145,161-175@12b6674`,
  `O _types.py:131-148,164-178@b90fe1f`), the `make_request_options` docstring (`I _base_client.py:1956`, `O :1960`) and the
  `could not resolve response (should never happen)` assert (`I :1071`, `O :1075`) are identical in I and O.

<!-- source: 03-stainless-reference/python-output-observed-v1-3.md -->

## Python output observed (v1, part 3: M5 evidence)

This page continues [part 1](python-output-observed-v1.md) and [part 2](python-output-observed-v1-2.md). It is the
evidence of M5 task 400 for the Python target ([F22](../02-spec/f22-python.md)). It covers environments, webhooks,
WebSockets and OAuth client credentials, plus the two provenance questions the M5 design leaves to this task. Stainlex
is an open-source SDK generator with the full functionality of Stainless that reads an unchanged `stainless.yml`.

The conventions of part 1 apply:
- behaviour is paraphrased and only short identifiers are quoted;
- a cite is `key path:line@sha7`;
- a path that does not start with `tests/`, `.github/` or a root file name is under `src/<pkg>/`.

Nothing fetched was run.

### Sources

| Key | Repository | Pin | Use |
|---|---|---|---|
| L | lithic-com/lithic-python | `a345491`, v0.130.0, released 2026-08-03 | **New, surface only.** Fixture `test/reference/lithic-python-0.130.0/reference.json`, 91 files, hash-pinned (D97) |
| P | openai/openai-python | `5e36cd3` (v2.53.0) and `03b3ec4` (v2.54.0) | The read of M4 task 311 ([part 2 §15](python-output-observed-v1-2.md)); cited at `5e36cd3` per ON-10 |
| A, I, O | as in part 1 | `40155da`, `12b6674`, `b90fe1f` | Comparison only |

**Why this L pin.** The release list of lithic-com/lithic-python puts v0.130.0 on 2026-08-03 and v0.131.0 on
2026-08-31, so v0.130.0 is the last release before 2026-08-12. The tag `v0.130.0` resolves to `a345491` (a lightweight
tag, so the SHA is the commit). It passes both halves of the rule:
- **Bannered.** Line 1 of `_client.py`, `_exceptions.py`, `__init__.py`, `pagination.py`, `resources/webhooks.py` and
  every `types/*webhook*` file read is the Stainless banner (`L _client.py:1@a345491`).
- **Pre-stlc.** `.stats.yml` still has four lines, including the spec URL and hashes (`L .stats.yml:1-4@a345491`). The
  stlc migration shrinks it to one line ([reference SDKs v1](reference-sdks-v1.md)). The workflows are only `ci`,
  `publish-pypi` and `release-doctor`, with no `stlc-*` workflow. `lib/` holds only `.keep`.

L is the same runtime vintage as O. `_streaming.py` and `_utils/_utils.py` are identical in L and O after the package
name is normalised (0 changed lines).

### 1. Environments (`environment=` and `ENVIRONMENTS`)

P has neither ([part 2 §15.4](python-output-observed-v1-2.md)). A, I and O have neither (topic 3). **L has both**, in
its bannered `_client.py`, so L is the only observed instance.

- **The map.** `ENVIRONMENTS` is a module-level `Dict[str, str]` from environment name to base URL, with two entries,
  `production` then `sandbox` (`L _client.py:129-132@a345491`). It is listed in the module's `__all__` (`:118`) and
  re-exported from the package `__init__` (`L __init__.py:9,79@a345491`). The URLs are literal strings with no `{var}`
  placeholder.
- **The argument.** Both clients take `environment`, typed as a `Literal` of the environment names (or `NotGiven`) and
  defaulting to `not_given`. It comes after `api_key` and `webhook_secret` and before `base_url`, which widens to
  `str | httpx.URL | None | NotGiven` (`L _client.py:145-148@a345491`, async `:581-584`). The client stores the choice
  on a private `_environment` attribute (`:140`, `:185`).
- **Resolution order** (`L _client.py:187-209@a345491`, async `:623-645`):
  1. A given, non-`None` `base_url` wins.
  2. Otherwise a given `environment` is used. If the `LITHIC_BASE_URL` variable is also set and `base_url` was not
     passed as `None`, construction fails with a `ValueError` that starts "Ambiguous URL" and tells the caller to pass
     `base_url=None` (`:192-195`). An unknown name raises a `ValueError` naming it (`:197-200`).
  3. Otherwise `LITHIC_BASE_URL` is used.
  4. Otherwise the environment becomes `production`, the map's first entry, and is stored (`:203-209`).
- **Copy.** `copy()` takes `environment` and passes both `base_url or self.base_url` and `environment or
  self._environment` to the new client, so the copied base URL wins (`L _client.py:468,504-505@a345491`).
- **README.** The usage example passes `environment="sandbox"`, with a comment that it defaults to `production`
  (`L README.md:38-42@a345491`).

These match the docs. The first `environments` entry is the default
([client and runtime](config-reference-client-and-runtime.md)), and lithic-node's "Ambiguous URL" error is already on
[F10](../02-spec/f10-client-and-environments.md) (S24).

**No evidence** for:
- `{var}` server variables in an environment URL;
- a per-environment variable name;
- whether the `LITHIC_BASE_URL` name is configurable beyond `default_env_prefix`;
- the `Literal` order when the config's order differs from the spec's order.

### 2. Webhooks

Both L and P have a bannered `resources/webhooks.py`. They agree on the outer shape and disagree on how verification
works.

| Construct | L (`resources/webhooks.py@a345491`) | P (`resources/webhooks/webhooks.py@5e36cd3`, part 2 §15.2) |
|---|---|---|
| Classes | `Webhooks(SyncAPIResource)`, `AsyncWebhooks(AsyncAPIResource)` (`:22`, `:88`) | Same |
| Async methods | Plain `def` (`:89-151`) | Same |
| Client property | Cached `webhooks`, imported inside the method (`L _client.py:430-433@a345491`) | Same |
| Secret option | `webhook_secret: str \| None`, read from `LITHIC_WEBHOOK_SECRET` when not given; listed in the constructor docstring; `copy()` carries it (`L _client.py:146,169-171,181-183,467,503@a345491`) | Same pattern with `OPENAI_WEBHOOK_SECRET` |
| `unwrap` | `(payload: str \| bytes, headers: HeadersLike, *, secret: str \| None = None)`. Verifies, then returns `json.loads` of the payload, typed `object` (`:23-32`) | Same signature. Returns the typed event union through `construct_type` |
| `verify_signature` | Same three parameters and no `tolerance` (`:34-59`) | Adds `tolerance=300` |
| No secret | `ValueError` naming the client's `webhook_secret` and the argument (`:47-52`) | `ValueError`, also naming the env var |
| Headers | `webhook-id`, `webhook-timestamp`, `webhook-signature`, each through `get_required_header` (`:54-58`) | Same trio, same helper |
| Check | Delegates to `standardwebhooks.Webhook(secret).verify(...)` (`:59`). The import is lazy. A missing package raises the package's base error, saying to install `lithic[webhooks]` (`:42-45`) | Hand-written HMAC-SHA256 on the standard library |
| Failure type | Whatever the library raises; the pinned files read do not wrap it. `APIWebhookValidationError(APIError)` is declared and exported but not raised there (`L _exceptions.py:57@a345491`, `__init__.py:38,62`) | `InvalidWebhookSignatureError(ValueError)` |
| Extra | `webhooks = ["standardwebhooks >= 1.0.1, < 2"]` (`L pyproject.toml:45@a345491`), also a dev dependency (`:63`) | None; the only extra is `realtime` |
| Typed parse | `parse(payload: str, *, headers: Mapping[str, str], secret: str \| bytes \| None = None)` verifies and builds `ParsedWebhookEvent` with `construct_type`. A bytes secret is decoded as UTF-8 first. `parse_unsafe(payload)` skips verification (`:61-85`) | No such methods |
| Event type | `ParsedWebhookEvent: TypeAlias = Union[...]`, a plain union with no discriminator annotation (`L types/parsed_webhook_event.py:435@a345491`). There is one file per event type, `types/<event>_webhook_event.py` | `Annotated[Union[...], PropertyInfo(discriminator="type")]` |

`api.md` lists all four methods, and `unwrap` and `verify_signature` are shown with `(*args)`
(`L api.md:642-649@a345491`). The README documents `parse`, `parse_unsafe`, `verify_signature` and the `webhooks` extra
(`L README.md:212-252@a345491`). It does not mention `unwrap`.

**Reading.**
- What the two agree on is the class pair, `unwrap` and `verify_signature` with one signature, the secret option and
  its variable, the header trio and the `ValueError` for a missing secret.
- How verification works differs. L's `standardwebhooks` extra matches the documented
  `standardwebhooks_extra_name` option ([targets](config-reference-targets.md)) and lithic-node's delegation
  ([F17](../02-spec/f17-webhooks.md), S27). P's hand-written check matches no documented option.
- `parse`/`parse_unsafe` are the verified and unverified pair that F17 says customers name. L's README calls them the
  primary API.

**UNCONFIRMED:**
- Which config decides between the library delegation and a hand-written check.
- Whether the default extra name is `webhooks`.
- Whether `unwrap` and `verify_signature` are emitted whatever the method config is.
- Why L's `unwrap` is untyped.
- Line-level authorship inside either file. The cache has no history, so it could not be checked.

### 3. WebSockets

L has no WebSocket code, extra or README section. A search of the 91 pinned files for `websocket` finds nothing, and
the extras are only `aiohttp` and `webhooks` (`L pyproject.toml:43-45@a345491`). The only Python evidence is still P's
bannered beta Realtime file, at bot-era lines ([part 2 §15.3](python-output-observed-v1-2.md)). That is **one
instance**.

**No evidence**, from L or P, for:
- the default WebSocket extra name, since P's `realtime` may be a rename through `websockets_extra_name`;
- naming for a method generated from `type: websocket`;
- reconnect, ping or backoff;
- more than one WebSocket endpoint in an SDK.

### 4. OAuth client credentials

- **L.** `auth_headers` sends the API key as the raw `Authorization` value (`L _client.py:450-452@a345491`). There is
  no token endpoint, no client ID or client secret, and no OAuth text in the pinned files.
- **P.** P has OAuth code, but it is not client credentials:
  - `auth/_workload.py` has no banner and exists only in P. It exchanges a workload-identity token using the
    `token-exchange` grant type (`P auth/_workload.py:15-16@5e36cd3`). That makes it tier 3 customer code, which is never
    evidence.
  - The bannered `_exceptions.py` declares `OAuthError(AuthenticationError)`, which reads `error` and
    `error_description` from the body (`P _exceptions.py:125-139@5e36cd3`). That file is Stainless-bannered at
    v2.53.0, so it passes the rule. Whether this class is generated or retained is UNCONFIRMED. It sits beside the
    customer workload-identity code.
- **Verdict.** There is no evidence for the shape of client credentials in Python. Task 414 writes OAuth to the F11
  contract (design decision 1). Nothing here changes that.

### 5. `git log -S` checks on A (`40155da`)

The pinned caches are file trees with no `.git`, and this task allows no network beyond the pinned fetch. No local
clone of anthropic-sdk-python exists in the workspace. **Both checks are UNCONFIRMED**, for that reason. No authorship
is inferred. Part 1 point 4 also warns that the bot re-commits retained human patches, so authorship would only
corroborate.

| Item | What the trees show | Verdict |
|---|---|---|
| `_streaming.py` event dispatch (`A _streaming.py:89-114@40155da`) | The stock loop has no dispatch in I (`:50-62`), O, or L (`L _streaming.py:54-62@a345491`, identical to O). P has its own, different dispatch in the same slot: a `[DONE]` stop, `thread.` events and an `error` check (`P _streaming.py:63-84@5e36cd3`, bannerless). So two customised SDKs each carry an SDK-specific dispatch in this loop | Codegen or hand-written: **UNCONFIRMED**. The `streaming.on_event` config would explain it, but no source ties it to these lines |
| `_decoders/jsonl.py` (`A`, 123 lines, no banner) | Absent from I, O, P and L. A's changelog names JSONL commits but not who wrote them: a `.close()` method and a smaller chunk size in 0.46.0 (`A CHANGELOG.md:1034,1042@40155da`, `137335c`, `38fb720`), and the raw JSONL results method in 0.84.0 (`:139`, `1009d4a`) | **UNCONFIRMED**. These SHAs are leads for a later history read |

Neither verdict changes a build. The design writes the `_streaming.py` slot to the F14 contract either way, and it
admits the JSONL names by rule (c).

### 6. Provenance per file

The banner rule is D103 item 2: a Stainless banner plus a release before the switch. Clauses (a), (b) and (c) are from
design §3.0.2 and apply only to bannerless runtime files.

| File | Admitted by | Admits |
|---|---|---|
| `L _client.py`, `__init__.py`, `_exceptions.py` | Banner rule (bannered, release 2026-08-03, pre-stlc) | §1 entirely; the `webhook_secret` option; the exception names |
| `L resources/webhooks.py`, `types/parsed_webhook_event.py`, `types/*_webhook_event.py` | Banner rule | §2's L column. Line-level authorship UNCONFIRMED |
| `L _utils/_utils.py` (`get_required_header`, `:384-400`) | **(a)**: identical in L and O, and also identical to I and P (part 2 §15.2). **(c)**: called from bannered `resources/webhooks.py` | The helper's name, signature and behaviour |
| `L _streaming.py` | **(a)**: identical in L and O | The stock loop (no dispatch) |
| `L pyproject.toml` (the `webhooks` extra) | None of the four. A package file seen in L only; P has no extra | Single-source. Corroborated by the documented `standardwebhooks_extra_name` key, but the default name is UNCONFIRMED |
| `L README.md`, `api.md` | Not runtime; corroboration only | — |
| `P resources/webhooks/webhooks.py`, `_client.py` at `5e36cd3` | Banner rule (part 2 §15.1, ON-10) | §2's P column |
| `P resources/beta/realtime/realtime.py` at `5e36cd3` | Banner rule plus the bot-era line check (part 2 §15.3) | §3, one instance |
| `P _exceptions.py` at `5e36cd3` | Banner rule (Stainless-bannered, release 2026-08-03) | The `OAuthError` name only. Line-level authorship UNCONFIRMED |
| `P auth/_workload.py` | Nothing: bannerless and P-only (tier 3) | No evidence |
| `A _streaming.py:89-114`, `A _decoders/jsonl.py` | Dispatch: nothing (A-only). JSONL: **(c)** from `A resources/beta/messages/batches.py:363@40155da`, names only | See §5 |

### 7. UNCONFIRMED (new on this page)

1. Which config selects `standardwebhooks` delegation (L) over a hand-written HMAC check (P), and the default
   webhooks extra name.
2. Whether `unwrap`/`verify_signature` are fixed output or come from method config, and why L's `unwrap` is untyped.
3. The default WebSocket extra name, and the naming of a WebSocket method generated from the spec.
4. Named-environment details beyond L's literal map, listed under "No evidence" in §1.
5. The shape of OAuth client credentials in Python.
6. Who wrote A's `_streaming.py` dispatch and `_decoders/jsonl.py`. Settling it needs a clone with history.

### Update, 2026-11-13: the runtime 1 files compared across A, I and O (task 405)

Each file was compared after the package name (`anthropic`, `isaacus`, `onebusaway`) and the environment variable
prefix (`ANTHROPIC`, `ISAACUS`, `ONEBUSAWAY_SDK`) were normalised. The table gives changed lines, counting
removed and added.

| File | A–I | I–O | A–O | What differs |
|---|---|---|---|---|
| `_types.py` | 2 | 3 | 5 | O declares `ArrayFormat`/`NestedFormat` here; A and I declare them in `_qs.py`. A adds `HttpxBinaryResponseContent` |
| `_compat.py` | 17 | 11 | 6 | I lacks the `by_alias` pass-through; A adds `model_parse_json` |
| `_qs.py` | 5 | 13 | 8 | where `ArrayFormat` lives; I raises `NotImplementedError` for `indices` |
| `_files.py` | 2 | 58 | 60 | O adds `deepcopy_with_paths` (`O _files.py:128-173@b90fe1f`) and the missing `f` at `:102`; A's error names its repository |
| `_utils/__init__.py` | 2 | 2 | 2 | `path_template` (A, O); `deepcopy_minimal` (A, I); A's `assert_overloads_in_sync` |
| `_utils/_utils.py` | 0 | 62 | 62 | O only: `extract_files(array_format=...)` (`O _utils/_utils.py:37-153@b90fe1f`) and no `deepcopy_minimal` |
| `_utils/_reflection.py` | 38 | 0 | 38 | A adds `assert_overloads_in_sync` |
| `_utils/_transform.py` | 4 | 0 | 4 | A also passes `__api_exclude__` to `model_dump` |
| `_utils/_typing.py`, `_utils/_compat.py` | 2 | 0–2 | 0–2 | one type-ignore comment |
| `_utils/_path.py` | — | — | 0 | I has none |
| `_datetime_parse`, `_json`, `_logs`, `_proxy`, `_resources_proxy`, `_streams`, `_sync` | 0 | 0 | 0 | identical |

The log variable is `<prefix>_LOG` in all three (`O _utils/_logs.py:17@b90fe1f`), so it follows the environment
variable prefix.

Three behaviours were found that a reader would not expect. Each is the same in A, I and O. The first two are kept, and the third changes nothing a caller sees:
- `_transform_file` passes a tuple on unread. `is_file_content` counts a tuple as file content
  (`O _files.py:29-32,66-71@b90fe1f`), so the tuple branch after it never runs.
- `removesuffix(s, "")` returns `""` (`O _utils/_utils.py:368-375@b90fe1f`).
- The async transform walks a `dict[str, T]` value with the sync transform (`O _utils/_transform.py:348-350@b90fe1f`).
  stainlex walks it with the async transform. The output is the same.

Importing `_files` before `_utils` fails, because each imports the other. O's package `__init__.py` imports
`_utils` first (`O __init__.py:7@b90fe1f`).

---

### Update, 2026-11-13: models and params read for the writer (task 409)

Read while building the `types/` writer (M5a task 409). Each item is new evidence for topic 2 or topic 5 of
[part 1](python-output-observed-v1.md); citations use part 1's form.

1. **isort keys (topic 2).** Besides `length-sort`, all three SDKs set `length-sort-straight = true`,
   `combine-as-imports = true` and `extra-standard-library = ["typing_extensions"]` (`A pyproject.toml:272-275@40155da`,
   `I pyproject.toml:259-262@12b6674`, `O pyproject.toml:259-262@b90fe1f`, the same four lines). That is why
   `typing_extensions` sorts with `typing`, and why `X as X, Y as Y` imports of one module stay on one line
   (`I __init__.py:9@12b6674`, `O types/__init__.py:5@b90fe1f`).
2. **A dot or a hyphen in a wire name becomes `_`** in the Python field name, with the wire name kept as the alias
   (`git_commit_id_describe_short … alias="git.commit.id.describe-short"`,
   `O types/config_retrieve_response.py:20,42@b90fe1f`).
3. **The params twin follows which side of the wire uses a model.** A model a request sends gets
   `<name>_param.py` with `<Name>Param` (`A types/text_block_param.py:14@40155da`); a model only requests use has the
   twin alone (`A types/metadata_param.py@40155da`, with no `metadata.py`); a model only responses use has no twin. A
   model that is not an object has a `TypeAlias` twin (`A types/model_param.py:10@40155da`). No pinned SDK has a
   shared request model, so where a `$shared` model's twin goes is UNCONFIRMED.
4. **The streaming union is left out of `__all__`.** `<Name> = Union[<Name>NonStreaming, <Name>Streaming]` closes the
   params module, but `__all__` lists only the base, the nested names and the two variants
   (`A types/completion_create_params.py:14-23,136@40155da`, `A types/message_create_params.py:22-31,333@40155da`).
   `types/__init__.py` still re-exports the union (`A types/__init__.py:90,112@40155da`).
5. **A nullable model field defaults to `None` even when it is required** (`A types/message.py:24,78,81,99@40155da`
   against `Message.required` in A's spec; `I types/ilgs/v1/segment.py:137@12b6674` against I's hash-matched spec).
   A params field that is required and nullable is `Required[Optional[T]]` (A `*_param.py`).
6. **Lists in params.** A list of a model that aliases scalars or literals is `List[…]`
   (`A types/completion_create_params.py:100@40155da` with `A types/anthropic_beta_param.py:10@40155da`); a list of
   object models, or of a union of object models, is `Iterable[…]` (`A types/message_create_params.py:45,200@40155da`).
7. **Field order conflicts across the SDKs.** Required fields come first in all three
   (`O types/agency_retrieve_response.py:15-33@b90fe1f` against its spec's alphabetical `Agency`;
   `A types/completion_create_params.py:26-101@40155da`). Within each group, I keeps spec order
   (`I types/reranking_create_params.py:13-60@12b6674`, `I types/ilgs/v1/segment.py@12b6674`; I's spec md5 matches its
   `.stats.yml` `openapi_spec_hash`), while A and O read alphabetical, with `id` first in A (`A types/message.py`,
   `A types/model_info.py@40155da`), against specs that cannot be tied to their SHAs. Which is Stainless's rule is
   UNCONFIRMED; the writer keeps spec order and labels it.

### Update, 2026-11-13: the base client compared across I and O (task 406)

After the package name is normalised, `_base_client.py` differs between I (`12b6674`, 2127 lines) and O (`b90fe1f`,
2131 lines) in one place. O alone moves a query written into the call's URL into the request's params, where the
call's own params win (`O _base_client.py:543-546@b90fe1f`). `GenericModel`, `FinalRequestOptionsInput` and
`FinalRequestOptions` in `_models.py` are identical in both (`I _models.py:748-756,794-872@12b6674`,
`O _models.py:828-836,874-952@b90fe1f`). Topic 4 of [part 1](python-output-observed-v1.md) holds for both. These
details were read alongside it:
- The backoff exponent is the number of retries already taken, measured against the call's own `max_retries` when it
  set one, and capped at 1000 (`O _base_client.py:757-765@b90fe1f`). The result is never negative (`:773`).
- An unreadable `retry-after-ms` falls through to `retry-after` (`:728-741`), and a wait of exactly 60 s is honoured
  (`:761`).
- Any exception from `send` is retried, not only httpx's transport errors. A timeout becomes `APITimeoutError` and
  anything else `APIConnectionError` (`:1012-1039`).
- `x-stainless-retry-count` and `x-stainless-read-timeout` are skipped only when the call's own headers name them,
  case-insensitively and `Omit` included. A client's default headers do not suppress them (`:447-457`).
- The read-timeout header is `str()` of the read timeout. O's `_constants.py` writes `timeout=60`, so O sends `60`
  (`O _constants.py:9@b90fe1f`); a constant written `60.0` sends `60.0`.
- The idempotency key is made once per non-GET call, before the first attempt, and reused on every retry (`:979-982`).
- `DEFAULT_CONNECTION_LIMITS` is 100 connections with 20 kept alive in both (`I _constants.py:11@12b6674`,
  `O _constants.py:11@b90fe1f`). Both declare `distro>=1.7.0, <2` and an `aiohttp` extra of `aiohttp` and
  `httpx_aiohttp>=0.1.9` (`I pyproject.toml:16,43-44@12b6674`, `O pyproject.toml:16,43-44@b90fe1f`).

### Update, 2026-11-13: pagination.py across A and L (task 412)

Of the three SDKs the task named, only A has a `pagination.py`; O and I have none (their `src/<pkg>/` has no such file), so the
cursor and id pages come from A and L. Both are bannered, and both extend the base client's pages with the same four members:
`data`, `_get_page_items` (returns `[]` when empty), `has_next_page` and `next_page_info` (`A pagination.py:13-47@40155da`,
`L pagination.py:18-55@a345491`). They differ in two places that stainlex maps to the config:
- **Where the cursor is read.** A's id page reads `last_id` and `first_id` from the page, sending `after_id` and, when the request
  sent `before_id`, `before_id` (`A pagination.py:35-47@40155da`): the `cursor` kind with a previous pair. L's page reads the last
  or first item's `token` through a `runtime_checkable` Protocol, sending `starting_after` or, when the request sent
  `ending_before`, `ending_before` (`L pagination.py:14-16,38-55@a345491`): the `cursor_id` kind.
- **Whether `has_more` is required.** A declares `Optional[bool] = None` and stops only on `False`
  (`A pagination.py:26-31@40155da`); L declares `bool` and returns `has_more and super().has_next_page()`
  (`L pagination.py:34-36@a345491`). Mapping the choice to a field's `required` flag is UNCONFIRMED.

L also has `SyncSinglePage`, whose `next_page_info` returns `None` with a docstring (`L pagination.py:98-120@a345491`), the page for
`fake_page`. No observed page serves `offset`, `page_number` or `cursor_url`.
---

### Update, 2026-11-13: resource modules read for the writer (task 410)

Read while building the `resources/` writer (M5a task 410). Each item is new evidence for topic 6 or topic 7 of
[part 2](python-output-observed-v1-2.md); citations use part 1's form.

1. **The path guard's message** is the same in A and O and is asserted by the generated tests:
   ``Expected a non-empty value for `<arg>` but received {<arg>!r}`` (`O resources/agency.py:66-67@b90fe1f`,
   `A resources/models.py:76@40155da`, `O tests/api_resources/test_agency.py:52-56@b90fe1f`). It is caller-visible,
   so it is kept verbatim (ON-27). This settles part 2's "a fixed message", which the skeleton had worded itself.
2. **The keyword tail** is typed `Headers | None = None` (and `Query`, `Body`), not `Optional[...]`
   (`O resources/agency.py:49-52@b90fe1f`, `I resources/embeddings.py:57-60@12b6674`).
3. **An argument is typed as its params field**, the required ones first (`I resources/rerankings.py:50-56@12b6674`),
   with two differences: a date-time argument is `Union[str, datetime]` with no `PropertyInfo`
   (`O resources/arrival_and_departure.py:105@b90fe1f`), and an inline object is its params module's class, the
   module imported by name (`Optional[reranking_create_params.ChunkingOptions]`, `I resources/rerankings.py:10,56@12b6674`).
4. **The params dict** sent through `maybe_transform` is keyed by the Python names in argument order, and the
   formatter collapses it when it fits (`A resources/beta/messages/batches.py:98@40155da`); a method with no path
   parameters passes its path as a plain string (`I resources/embeddings.py:102@12b6674`).
5. **A wrapper's argument list ends with a comma**, which keeps `resource.method,` on its own line
   (`O resources/agency.py:135-137@b90fe1f`).
6. **`resources/__init__.py`** imports the six classes of each module without `as` and lists them in `__all__` in
   resource order; the import statements are sorted by the formatter (`I resources/__init__.py:3-75@12b6674`).
7. **The streaming overloads** carry docstrings in A, so how an overload without one is laid out is not observed.
   The writer leaves its body `...`, which the formatter puts on the signature's last line (UNCONFIRMED).


### Update, 2026-11-13: models, responses and streams compared across A, I and O (task 407)

After the package and client names are normalised, I and O differ in these files only by vintage:
- `_models.py` (I 872 lines, O 952): O alone has `EagerIterable` (`O _models.py:409-476@b90fe1f`), 80 lines that
  nothing in O calls.
- `_response.py` (7 lines) and `_streaming.py` (11 lines): O passes the call's options to a stream
  (`O _response.py:155,166,180@b90fe1f`, `O _streaming.py:26,35,40@b90fe1f`); I does not.

These details were read alongside topic 5 of [part 1](python-output-observed-v1.md) and topic 7 of
[part 2](python-output-observed-v1-2.md):
- `construct` keys each field by its alias, else its name, and stores every key the model does not declare as
  an extra field. An aliased key is therefore also kept as an extra, so `to_dict(use_api_names=False)` still
  holds it (`O _models.py:224-246@b90fe1f`).
- A `None` value takes the field's default (`:480-481`). A union is validated first, then built as the variant
  its discriminator names, then as the first variant that builds (`:593-628`). An int read as a float stays an
  int when the float would change it (`:658-665`).
- The non-JSON body path: a model `cast_to` still tries the body as JSON; under strict validation a non-JSON body
  raises `APIResponseValidationError` naming the content type; otherwise the text is returned
  (`O _response.py:240-264@b90fe1f`).
- A raw or streamed wrapper marks the call with `X-Stainless-Raw-Response` (`raw` or `stream`) and, for a custom
  response class, `____stainless_override_cast_to` (`O _response.py:650-817@b90fe1f`, `O _constants.py:5-6@b90fe1f`).
  The next page of a raw call drops the marker (`O _models.py:920-926@b90fe1f`, `O _base_client.py:201@b90fe1f`).
- A JSON Lines body is read 64 bytes at a time, one value per line, and the last line need not end in a line
  break (`A _response.py:142-161@40155da`, `A _decoders/jsonl.py:43-60@40155da`). A blank line fails `json.loads`
  in A.
- openai-python's dispatch raises `APIError(message, request, body=error)`, the message being the error's
  `message` or `An error occurred during streaming` (`P _streaming.py:63-84@5e36cd3`); A's raises
  `_make_status_error` with the event data (`A _streaming.py:105-114@40155da`). Both are customised; neither is the
  stock loop.

### Update, 2026-11-14: repository tooling files (task 419)

Read from the pinned cache (`pnpm reference:fetch`, which now includes these three paths for I, O, A and openai-python).
- `Brewfile` is one formula and a blank line: `brew "rye"` in I and O (`I Brewfile:1@12b6674`, `O Brewfile:1@b90fe1f`),
  `brew "uv"` in A (`A Brewfile:1@40155da`).
- `.python-version` is one line: `3.9.18` in I, O and A (`:1` of each), `3.10.16` in openai-python 2.53.0
  (`P .python-version:1@5e36cd3`), whose `requires-python` is `>= 3.10` (`P pyproject.toml:22@5e36cd3`). The pin tracks the lowest
  supported minor in both cases seen; the pin for any other minor is UNCONFIRMED.
- `noxfile.py` exists only in the Rye repos (I, O, openai-python), 9 lines and identical: one session,
  `test-pydantic-v1`, that installs from `requirements-dev.lock`, then `pydantic<2`, and runs pytest with
  `--showlocals` and `--ignore=tests/functional` (`I noxfile.py:1-9@12b6674`). A has none.
- openai-python narrows the classifiers, pyright `pythonVersion` and ruff `target-version` to its floor
  (`P pyproject.toml:26-30,173,257@5e36cd3`: 3.10 to 3.14, `"3.10"`, `py310`); I, O and A write `py38` under a 3.9 floor.

### Update, 2026-11-14: paginated methods and a page_number page (task 434)

- **H, honcho-python-core** (`9be4f05`, tier A with a fetch-only config pin, ON-26) has a bannered `pagination.py`, and its
  `.stats.yml` is the four-line pre-stlc form.
- Its one scheme, `page` (`page_number`), is paired with the config at `honcho-stainless-config@d0fe5dad`. The
  `SyncPage`/`AsyncPage` fields are `total`, `items`, `page`, `size` and `pages`, in config order and each `Optional` except
  the items (`H pagination.py:13-18@9be4f05`).
- H has no `has_next_page` override. Its `next_page_info` reads `self.page`, treats `None` as 1, returns `None` once
  `self.pages` is reached, and otherwise asks for `PageInfo(params={"page": current_page + 1})` (`:27-37`). Its list methods
  POST with `body=` and `query=` both, then `method="post"` (`H resources/workspaces/peers/peers.py:154-173@9be4f05`).
- P has a `pagination.py` (`P pagination.py@5e36cd3`, Stainless-bannered, identical at 2.54.0) with four
  schemes:
  - `SyncPage`, a page with no next page and an extra `object` field;
  - `SyncCursorPage`, which reads the last item's `id` into `after`;
  - `SyncConversationCursorPage`, which reads `last_id`;
  - `SyncNextCursorPage`, which reads `next`.

  None of them is an offset, `cursor_url`, top-level-array or `continue_on_empty_items` page.
- The paginated method shape is the same in A and H: the async twin is a plain `def` that returns an `AsyncPaginator` and
  calls the sync `maybe_transform` (`A resources/models.py:220-283@40155da`; `H resources/workspaces/peers/peers.py:524,537,570-576@9be4f05`).
  A POST passes `model=` and then `method="post"` (`H peers.py:171-172`).

<!-- source: 03-stainless-reference/python-output-observed-v1-4.md -->

## Python output observed (v1, part 4: M5 evidence)

This page continues [part 3](python-output-observed-v1-3.md), whose conventions and evidence letters apply (A =
anthropic-sdk-python `@40155da`, P = openai-python v2.53.0 `@5e36cd3`). It records the forms M5 task 480 writes, the docstring layout of task 432, and the method docstrings of task 432-M.

### An alias with classes, and an object with properties and a map (task 480, 2026-11-22)

Read from the pinned cache. The two P files are newly pinned in `test/reference/openai-python-2.53.0/reference.json`;
their content at `5e36cd3` matches the 2.54.0 copies line for line below the banner.

- A model whose union holds inline objects puts the objects' classes in its own module, before the alias. `__all__`
  lists the alias first, then the classes. The model side keeps the discriminated form
  (`P types/realtime/realtime_audio_formats.py:9-36@5e36cd3`). The params twin is the same, with `TypedDict` classes and
  a plain `Union` (`P types/realtime/realtime_audio_formats_param.py:8-35@5e36cd3`). A aliases declared models only
  (`A types/content_block.py:20-38@40155da`).
- In a params twin, an object with properties and extra keys is three statements before the class that holds it:
  - a `<Name>Typed` `TypedDict`;
  - `set_pydantic_config(<Name>Typed, {"extra": "allow"})`;
  - `<Name>: TypeAlias = Union[<Name>Typed, Dict[str, object]]`.

  The field names the alias. `__all__` lists the alias and leaves out the `Typed` class
  (`A types/tool_param.py:9,12-34@40155da`). `A types/beta/beta_tool_param.py:11-30@40155da` shows the `Typed` class,
  the alias and `__all__` the same way, but has no `set_pydantic_config` line, though the pinned spec gives both the
  same schema. When Stainless writes that line is therefore UNCONFIRMED. No pinned SDK has a `Typed` model class.

### The model and params docstring layout (task 432, 2026-11-28)

Read from the pinned caches (A, I = isaacus-python `@12b6674`, O = OneBusAway python-sdk `@b90fe1f`). Every docstring
below sits at four spaces, in a `types/` module. The text is the schema's `description`; what is recorded is the layout.
Checked by rendering each spec description with the rules and comparing the result with the cache: all 178 class and
field docstrings of I's `types/` from I's hash-verified spec, all 476 of O's from its cached spec, and 779 of A's 796
from A's cached spec. The other 17 of A's hold text the cached spec does not, most of them JSON that A reformats inside a
fence (`A types/beta/beta_message.py:39-63`). O's and A's specs cannot be tied to their SHAs, so their agreement
corroborates the rules and does not pin them.

**Where.**
- A field's docstring is on the lines after the field (`O types/vehicles_for_agency_list_response.py:31-35`).
- A class's docstring is its first statement, followed by a blank line (`:28-31`). That holds for a model, an inline
  object's class, the `…Typed` class of an object with a map (`A types/tool_param.py:15-19`) and a model's params twin
  (`A types/direct_caller.py:11`, `direct_caller_param.py:11`).
- A method's params class has none (`I types/reranking_create_params.py:13`), and neither has a page's field
  (`A pagination.py:13-17`).
- A streaming split's discriminator field carries its docstring in both classes (`A types/message_create_params.py:317-330`).
- A `TypeAlias` model has none, though its schema has a description (`A types/model.py:8`, `types/tool_choice_param.py:15`).
- A field typed by a reference to a schema that is not a declared model carries the referenced schema's description, as
  does that schema's class (`O types/vehicles_for_agency_list_response.py:49,172`).

**One line or three.** A single paragraph of up to 79 characters is `"""…"""` (`A types/model_capabilities.py:37`,
`I types/embedding_response.py:22`). At 80 characters it takes three lines: `"""`, the text and `"""`
(`I types/extractions/qa/answer_extraction_response.py:30-32`).

**Field docstrings.**
- **Paragraphs.** Blocks are split at blank lines and written one blank line apart. Inside a paragraph every run of
  whitespace becomes one space, and a table is reflowed as prose with the rest (`I types/ilgs/v1/person.py:102-103`).
- **Wrapping.** Lines are filled greedily to 80 characters after the indent (`O types/vehicles_for_agency_list_response.py:63-67`).
  A word longer than that overflows its own line (`A types/thinking_config_enabled_param.py:20-22`). A Markdown link is
  never split (`I types/reranking_create_params.py:42-44`). A word such as `2.` never starts a line: the word before it
  moves down with it (`I types/ilgs/v1/segment.py:87-88`).
- **The opening line.** The first paragraph sits on the opening `"""` line when it is at most 81 characters and more
  blocks follow (`I types/reranking_create_params.py:21-27`; 81 at `O types/trip_for_vehicle_retrieve_params.py:26`).
  Otherwise the opening `"""` stands alone (82 at `I types/ilgs/v1/document.py:113-119`). The closing `"""` always has a line
  of its own.
- **The summary.** A first paragraph of more than 79 characters has its first sentence (up to `. `) split off as a
  paragraph of its own when the sentence is at most 81 characters (`O types/trip_for_vehicle_retrieve_params.py:26-30`,
  `A types/messages/message_batch.py:65-71`). O splits every such sentence of 81 characters or fewer and none of 83 or
  more (`O :20-23`, 88 characters). I's spec has no case either way, so the rule rests on O and A only.
- **Lists.** A `- ` item starts its own line, wrapped under a two-space hanging indent, with no blank line between items
  (`A types/message_create_params.py:216-220`).
- **Fences.** A fenced block keeps its lines (`A types/completion_create_params.py:47-49`), but A reformats JSON inside
  one (`A types/beta/beta_message.py:39-63`).
- **Escapes.** A backslash is written as the text has it: A writes `\n` (`A types/beta/beta_message.py:74`).

**Class docstrings** keep each paragraph line for line and never wrap (`I types/extractions/qa/answer_extraction_response.py:60-62`,
92 characters; `A types/beta/beta_container_upload_block_param.py:14-17`). They use the same one-line and opening-line rules:
the first paragraph is on the opening line at 77 characters (`I types/ilgs/v1/span.py:9`) and alone at 175
(`I types/ilgs/v1/date.py:13`). No class splits off a summary.

**UNCONFIRMED.**
- The class opening-line threshold between 78 and 174 characters; stainlex uses the field's 81.
- What ends a sentence other than `. `.
- List markers other than `- `, numbered lists, headings and block quotes.
- The code formatting A applies inside a fence; stainlex keeps the fence as written.
- How `"""`, a text ending in `"`, or a backslash that starts no Python escape (`\d`, a Windows path, `\x` without
  two hex digits) is written: no pinned docstring holds one. stainlex escapes every `"` another `"` follows (and, on one
  line, a last `"`), and doubles such a backslash and every `\N`, so the module loads under `-W error`; a backslash
  that starts an escape is kept, as A keeps `\n`.
- A class with a docstring and no field.

### The method and wrapper-property docstrings (task 432-M, 2026-11-28)

Read from the pinned caches (A, I, O; P at `5e36cd3`). Each sits at eight spaces, in a `resources/` module. What stainlex
writes from these, and what stays UNCONFIRMED, is on the [F22 notes](../02-spec/f22-python-m5a.md#432-m-the-method-and-wrapper-property-docstrings-2026-11-28).

- **Text.** The operation's `description` when it has one, else its `summary`: O writes the description where the
  spec gives both (`O resources/agency.py:54-55`) and the summary where it gives only that (`O resources/block.py:54-55`).
- **Forms.** `"""config"""` on one line for a method with no argument besides the request options
  (`O resources/config.py:52`); a longer text wrapped at 80 under an opening `"""` of its own, with no `Args:`
  (`O resources/agencies_with_coverage.py:52-55`). A first paragraph whose wrapped line holds a sentence end with more
  text after it on that line goes on the opening line up to that sentence end, cut from the paragraph as already
  wrapped (`A resources/messages/batches.py:100-108,143-149`; `P resources/files.py:73-77`, `resources/images.py:66-68`).
  One whose first sentence ends a wrapped line is not cut (`P resources/images.py:619-621`, and `:745`, `:871`,
  `:1624`, `:1750`, `:1876`). The rule is UNCONFIRMED: A's spec is not tied to its SHA and P's is not pinned.
- **`Args:`.** Present for any argument besides the request options, even an undocumented path argument
  (`O resources/agency.py:57-64`). One entry per documented argument in signature order, so a stream overload in its
  own (`A resources/completions.py:111,209`), a header argument included (`A resources/models.py:65`), an undocumented
  one left out (`O resources/routes_for_location.py:60-75`). An entry wraps at 80 not counting `name: `, later lines at
  four more spaces (`I resources/embeddings.py:65-91`), with no summary split
  (`O resources/arrivals_and_departures_for_location.py:80-81`, whose field docstring splits it,
  `O types/arrivals_and_departures_for_location_list_params.py:29-32`). Four fixed request-option entries end it
  (`O resources/agency.py:58-64`, `I resources/embeddings.py:93-99`).
- **Overloads.** Every stream overload carries the docstring before `...`; the `@required_args` implementation has none
  (`A resources/completions.py:69-152,367-386`).
- **Path arguments.** A lists one (`A resources/models.py:63`); O lists none (`O resources/agency.py:57-64`) although its
  cached spec describes the parameter. A's spec repeats the description on the parameter's schema and O's does not.
  Neither spec is tied to its SHA, so the rule is UNCONFIRMED.
- **Wrapper properties.** Fixed text with a README link on the SDK's own repository
  (`I resources/embeddings.py:30-35,40-44`, `O resources/agency.py:26-31,36-40`, `A resources/models.py:27-32,37-41`).
  The client's wrapper properties and the sub-resource accessors have none (`I _client.py:128-134`,
  `I resources/classifications/classifications.py:20-22,73-75`).
- **Unexplained.** A and P put a short one-sentence text on the opening line in some methods and not others of the same
  file (`A resources/beta/files.py:80` against `:148`; `P resources/files.py:205` against `:165`).

<!-- source: 03-stainless-reference/python-output-observed-v1-5.md -->

## Python output observed (v1, part 5: query and body together, header parameters)

This page continues [part 4](python-output-observed-v1-4.md). The conventions and evidence letters of
[part 3](python-output-observed-v1-3.md) apply:
- A = anthropic-sdk-python v0.90.0 `@40155da`;
- I = isaacus-python `@12b6674`;
- O = OneBusAway python-sdk v1.31.0 `@b90fe1f`;
- H = honcho-python-core `@9be4f05`;
- L = lumaai-python `@6360134`;
- lithic = lithic-python v0.130.0 `@a345491`.

lithic is pinned for its surface only: its cache holds one `resources/` file. openai-python v2.54.0 `@03b3ec4` carries
the Castiron banner, so it never counts as evidence ([breaking changes observed](breaking-change-observed-v1.md) §1).
It is named below as a lead only.

Everything here was read from the pinned caches in `test/reference/.cache` (task py-writer-gaps, 2026-12-06). The
search was mechanical:
- every method of every pinned `resources/` module was scanned for a `query=` and a `body=` transform in one body;
- every `extra_headers` merge was scanned for `strip_not_given`.

### 1. Query and body parameters on one method

**Where it is shown.** Among the Stainless pins, only H shows it. H has five methods, all paginated `POST` lists:
- `workspaces.list` (`H resources/workspaces/workspaces.py:135-185`);
- `workspaces.peers.list` (`resources/workspaces/peers/peers.py:120`);
- `workspaces.peers.sessions.list` (`resources/workspaces/peers/sessions.py:47-105`);
- `workspaces.sessions.messages.list` (`resources/workspaces/sessions/messages.py:185-246`);
- `workspaces.sessions.list` (`resources/workspaces/sessions/sessions.py:131`);
- the async twins of all five.

A, I, O, L and the cached lithic file show none.

**The rules H shows.**
- **Signature.** Every argument is keyword-only, after `*`.
  - A required keyword path parameter comes first.
  - Then come the query arguments, alphabetical: `page, reverse, size`.
  - Then come the body arguments: `filters`.
  - Each optional argument is `T | Omit = omit` (`H resources/workspaces/sessions/messages.py:189-193`,
    `resources/workspaces/peers/sessions.py:51-54`).
  - Sorted as one list, `filters` would come first: `workspaces.list` writes `page, size, filters`
    (`H resources/workspaces/workspaces.py:138-140`).
- **One params type.** One `TypedDict` holds the keyword path field, then the query fields, then the body field, in
  the signature's order (`H types/workspaces/sessions/message_list_params.py:11-23`,
  `types/workspaces/peers/session_list_params.py:11-21`).
- **The call.**
  - The body fields go in a dict passed as the call's `body=maybe_transform({...}, x_params.XParams)`, after `page=`.
  - The query fields go in their own dict, passed as `query=maybe_transform({...}, x_params.XParams)`. That is the last
    argument of `make_request_options(...)`, after `timeout=timeout`.
  - Both use the same params type (`H resources/workspaces/sessions/messages.py:229-243`,
    `resources/workspaces/peers/sessions.py:88-101`).
  - A keyword path parameter goes in neither dict.
- **The async twin.** Being paginated, it is a plain `def` that returns its `AsyncPaginator` unawaited. Both transforms
  are the plain `maybe_transform` (`H resources/workspaces/sessions/messages.py:453-461,495-511`,
  `resources/workspaces/peers/sessions.py:128-135,167-182`). The module then imports `maybe_transform` alone
  (`resources/workspaces/peers/sessions.py:10`).
- **The docstring.** `Args:` follows the signature's order and leaves out the undocumented `filters`
  (`H resources/workspaces/sessions/messages.py:203-213`), as for any other undocumented argument
  ([part 2](python-output-observed-v1-2.md)).

**What stainlex writes from this (task py-writer-gaps).**
- `orderRequestFields` puts the body fields after the others in each group (required, then optional). It does so only
  when the fields hold both query and body params, so every other method keeps its order.
- `renderParamsTransforms` writes one transform per location.
- Both go through the one params type.

**UNCONFIRMED.**
- **A call that is not paginated.** No Stainless pin shows one. Stainless writes `self._post(path, body=...,
  options=make_request_options(..., query=...), cast_to=...)`, with `await async_maybe_transform` in the awaited async
  twin. That is H's pairing composed with the single-location forms already cited
  (`O resources/arrival_and_departure.py:78-97`, `I resources/embeddings.py:101-117,194-196`).
- **A required body field beside a required query field.** H's methods have neither, only a required keyword path
  parameter. The body-last split is therefore applied within each group.
- **Still refused.** Query and body together beside a stream, or beside a body that is not JSON. No pin shows either
  (`Unsupported/NotYetWritten`, `query and body parameters together`).
- **H's own five methods are still refused by stainlex, for another reason.** Their body schema is a union of a model
  and `null`, which the SDK model sends whole (`a body sent whole`). H writes that body's one property, `filters`, as
  an argument. The writer rules above are tested on `test/fixtures/target-python/query-and-body`, an operation shaped
  like `messages.list`, and on the conformance scenario `f19-query-and-body`.

### 2. Header parameters

**The one shown form is a list.** A's methods with a header parameter all take `betas`:
- the argument is a list, `betas: List[AnthropicBetaParam] | Omit = omit` (`A resources/models.py:48`);
- it is merged as `extra_headers = {**strip_not_given({"anthropic-beta": ",".join(str(e) for e in betas) if
  is_given(betas) else not_given}), **(extra_headers or {})}` (`A resources/models.py:77-80`).

Every A method with a header merge has this shape, across `resources/models.py`, `completions.py`, `beta/files.py`, `beta/models.py`,
`beta/messages/batches.py`, `beta/messages/messages.py` and `beta/skills/*.py`. The beta files also add a fixed beta
value to the join. The stainlex writer already writes this form (task 478).

**No scalar header parameter is shown.**
- I, O, H and L have no `strip_not_given` header merge at all. Their only `extra_headers` lines set a fixed `Accept` or
  `Content-Type`, for example `L resources/generations/generations.py:231` and
  `H resources/workspaces/sessions/messages.py:291`.
- The cached lithic file has none.
- openai-python v2.54.0 merges only the `openai-beta` list, in A's form (`resources/beta/responses/input_items.py:88-91`),
  and is Castiron in any case.
- No pinned SDK's generated tests pass a header keyword argument.

So a scalar header parameter, such as lumaai's synthetic regeneration patch 07 (`X-Adoption-Trace`, an optional
string) or the conformance fixture's `x-trace-id`, stays refused as `a header parameter` (UNCONFIRMED, owner F22). That
covers how its value is converted, its merge form, its argument name and its place in the signature. The list form
must not be extended to a scalar without a pin that shows one.

### `id` words in type names (follow-up 481-T, 2026-12-06)

Read from the pinned caches. The writer's rule is in the [F22 surface notes](../02-spec/f22-python-surface-2.md).

| Observation | Evidence |
|---|---|
| A plural `ids` word after another word is written `IDs`, in the resource classes, the response type and its nested class | O `resources/route_ids_for_agency.py:23`, `types/route_ids_for_agency_list_response.py:11,14,22`, `resources/stop_ids_for_agency.py:23`@b90fe1f |
| The same in `types/__init__`, the `api.md` headings, the client imports and the generated test classes | O `types/__init__.py:36,38`, `api.md:115,151`, `_client.py:90,92`, `tests/api_resources/test_route_ids_for_agency.py:17,59`@b90fe1f |
| The singular in a camelCase wire word is `ID`: the item of `nearbyStopIds` is `…DataEntryNearbyStopID` | O `types/arrivals_and_departures_for_location_list_response.py:277`@b90fe1f |
| The module keeps `ids` as one snake_case word | O `types/route_ids_for_agency_list_response.py`@b90fe1f |
| No class name has an `Id` or `Ids` word after another word, and none has another plural initialism (`Urls`, `URLs`, `Apis`) | A, I, O, L, lithic and H, their whole `src/` trees |

Go writes the same words the same way ([Go part 16](go-output-observed-v1-16.md)). A leading or bare `ids`, and any
other plural initialism, are shown by no pin (UNCONFIRMED).

<!-- source: 03-stainless-reference/python-output-observed-v1.md -->

## Python output observed in public Stainless SDKs (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless that reads an unchanged
`stainless.yml`. This page records the shape of the Python SDKs that Stainless generated, as seen in three
public repositories. It is the evidence base for the Python target ([F22](../02-spec/index.md)). Everything is
paraphrased: it describes the code and does not copy it. Short identifiers are quoted.

It is one of two pages. This one holds the sources, the banner rule, the drift table, topics 1 to 5 and the
UNCONFIRMED list. [Part 2](python-output-observed-v1-2.md) holds topics 6 to 14. The method is read-only: the
sources were read from shallow checkouts at pinned SHAs and nothing from them was run.

### Sources and citation form

| Key | Repository | Pinned ref | Generator vintage |
|---|---|---|---|
| A | anthropics/anthropic-sdk-python | `40155da`, v0.90.0, 2026-04-07 | uv, heavily customised. The primary source |
| I | isaacus-dev/isaacus-python | `12b6674`, v0.16.0, 2026-02-05 | Rye, Prism, a small API with no streaming or pagination. Closest to a stock SDK |
| O | OneBusAway/python-sdk | `b90fe1f`, v1.31.0, 2026-08-23 | Rye, Steady, 30 endpoints, no streaming. The newest edition |

A citation is `key path:line@sha7`. A path that starts with `scripts/`, `tests/`, `.github/` or `bin/`, or that is a
root file, is relative to the repository root. Any other path is under `src/<pkg>/`, where `<pkg>` is
`anthropic`, `isaacus` or `onebusaway`. Line numbers were re-read against the pinned SHAs for this page. They
are not copied from the recon draft, which was off in several places (see "Corrections to the recon" below).

Retrieved 2026-11-10.

### What counts as generated: the banner rule

The Stainless banner is a first line saying the file was generated from the OpenAPI spec (the exact line is in
`I _client.py:1@12b6674`). Under the provenance rule
([design §3.4](../07-implementation/phase-2/m4-design-v1.md), D103 item 2) a Python file counts as Stainless
evidence only when it carries the banner. Checking every `.py` file in the three repositories gives three tiers,
not two.

| Tier | Files | Evidence status |
|---|---|---|
| 1. Banner present | Root modules `__init__`, `_client`, `_constants`, `_exceptions`, `_resource`, `_version` (and `pagination` in A). Every file under `resources/` and `types/`. `tests/api_resources/**`. A few `examples/` files | Counts as generator output |
| 2. No banner, fixed runtime | `_base_client`, `_models`, `_types`, `_streaming`, `_response`, `_qs`, `_files`, `_compat`, `_utils/*` (and A's `_legacy_response`, `_decoders/jsonl`). Also the generic `tests/test_*.py` | Fails the literal rule. See below |
| 3. No banner, customer code | A: `lib/**` (apart from banner-bearing `lib/bedrock` and `lib/vertex` files), `tools/`, `types/parsed_message.py`, `types/beta/parsed_beta_message.py`, `helpers.md`, `tools.md`, `tests/lib/**`, `tests/decoders/` | Never evidence |

Four points follow.

1. **The runtime core has no banner, in any repository.** A scan of `src/<pkg>/*.py` in I and O (both stock,
   with an empty `lib/`) shows that `_base_client.py`, `_models.py`, `_streaming.py` and the rest start with no
   banner. The recon draft said the opposite. Taken literally, the §3.4 rule would exclude the most important
   Python evidence (retries, headers, models, streaming).
2. **The Go clause fits tier 2 and should be applied to it.** §3.4 admits Go runtime files that are identical
   across two independent SDKs of the same vintage. The tier-2 files are the same kind of file. After
   normalising the package name, `_utils/_json`, `_sync`, `_proxy` and `_logs` are byte-identical across A, I and O,
   `_utils/_transform` and `_typing` are identical in I and O, and `_path` in A and O. Larger files (`_base_client`,
   `_models`) differ by 4 to 80 lines between I and O, so they are the drift table's subject, not a byte contract.
   This page therefore treats tier 2 as evidence **when I and O agree** and labels any A-only line as customised.
   The rule needs a ruling: see the concerns in the task report.
3. **A banner does not make every line generated.** A's `_constants.py` carries the banner but holds customer
   constants (the two legacy prompt strings and a per-model token map, `A _constants.py:16-29@40155da`). This
   matches the third bullet of §3.4 (a line counts only if a codegen commit introduced it, which this recon
   could not check, so such lines are labelled custom here).
4. **Commit author is not a signal.** Stainless re-commits preserved human patches under the bot's name, so the
   bot dominates even customised files. The banner is the discriminator and authorship is only corroboration.

All three pinned releases come from before any generator switch, so the "release before a switch" clause is met.

### Drift across the three repositories

Ordered oldest to newest by evidence. "Absent" means the grep found nothing in that repository.

| # | Difference | A (Apr 2026) | I (Feb 2026) | O (Aug 2026) |
|---|---|---|---|---|
| 1 | Mock server | Steady `0.20.2` (`A scripts/mock:25@40155da`) | Prism `5.15.0` (`I scripts/mock:24@12b6674`) | Steady `0.22.1` (`O scripts/mock:8@b90fe1f`) |
| 2 | Package manager | uv, switched at 0.52.2 (`A CHANGELOG.md:829@40155da`) | Rye | Rye |
| 3 | `path_template()` percent-encoding helper | present (`A _utils/_path.py`) | absent | present (`O _utils/_path.py:78@b90fe1f`) |
| 4 | `EagerIterable`, `deepcopy_with_paths` | absent | absent | present, emitted though unused (`O _models.py:476`, `O _files.py:128@b90fe1f`) |
| 5 | `<PKG>_CUSTOM_HEADERS` env var | absent | absent | present (`O _client.py:158-166@b90fe1f`) |
| 6 | Query kept from a hard-coded URL | present (`A _base_client.py:558@40155da`) | absent | present (`O _base_client.py:545@b90fe1f`) |
| 7 | TCP keep-alive transport, `x-stainless-timeout` header | present (`A _base_client.py:851`, `:444@40155da`) | absent | absent |
| 8 | `.stats.yml` keys | four | four | one (`configured_endpoints` only, `O .stats.yml:1@b90fe1f`) |
| 9 | Release plumbing | Stainless trigger action | none in repo | own workflow plus staging sync |
| 10 | `Querystring` `indices` array format | implemented, `k[0]=a` (`A _qs.py:103-107@40155da`) | raises `NotImplementedError` (`I _qs.py:103-104@12b6674`) | implemented (`O _qs.py:99-103@b90fe1f`) |
| 11 | `Stream` and `AsyncStream` constructors take `options` | yes (`A _streaming.py:58,177@40155da`) | no (`I _streaming.py:28,91@12b6674`) | yes (`O _streaming.py:35,100@b90fe1f`) |
| 12 | Module holding the raw-response wrapper | `_legacy_response` (A only, `A _legacy_response.py:378@40155da`) | `_response` (`I _response.py:735@12b6674`) | `_response` (`O _response.py:740@b90fe1f`) |

Rows 1 and 2 are the switch points: O's changelog records the move from Prism to Steady (`O CHANGELOG.md:164@b90fe1f`).
Row 4 means a newer generator emits helpers before any resource uses them, so stainlex should emit them with
the runtime, not on demand. Rows 10 to 12 are tier-2 differences: where I differs from A and O, the older vintage lacks a feature, and the newest
vintage (O) is the target. `openapi_dumps` (`_utils/_json.py`) exists in all three, so it is not drift.

Under D103 item 7, stainlex reproduces the newest vintage (O) and lists A-only items as divergences or custom code.

### Corrections to the recon

The R6 recon draft was checked against the pinned sources while writing this page. Four claims did not hold and are
corrected here, and several line references were moved:

- "Every generated file starts with the banner": false for tier 2 (above).
- `src/open_transit/lib/` in O is not custom helper code. It holds only a `.keep` file, as O's `src/onebusaway/lib/`
  does. The name is the SDK's earlier project name (`O .github/workflows/ci.yml:67@b90fe1f` still names an
  `open-transit-python` mirror), so it is most likely a rename leftover. UNCONFIRMED.
- "I has an f-string bug in `_files.py` that O fixed": false. Both have the `f` prefix (`I _files.py:58@12b6674`,
  `O _files.py:60@b90fe1f`). The row is dropped.
- The async list method's signature was UNCONFIRMED in the recon. It is now read (topic 8, in part 2).

---

### 1. Repo layout

Top level in A: `.devcontainer .github .inline-snapshot .vscode bin examples scripts src tests`, then
`.python-version`, `.release-please-manifest.json`, `.stats.yml`, `Brewfile`, `CHANGELOG.md`, `CONTRIBUTING.md`,
`api.md`, `pyproject.toml`, `release-please-config.json`, the lock files, and the docs `README.md`, `SECURITY.md`,
`helpers.md`, `tools.md`. The Rye repos (I, O) have `noxfile.py`, `requirements.lock` and `requirements-dev.lock`
instead of `uv.lock`. `helpers.md`, `tools.md` and `.inline-snapshot/` exist only in A and are customer files.

`src/<pkg>/` modules common to all three: `__init__ _base_client _client _compat _constants _exceptions _files _models
_qs _resource _response _streaming _types _version`, `py.typed`, and the directories `_utils`, `lib`, `resources`,
`types`.

- A only: `_legacy_response.py`, `_decoders/jsonl.py`, `pagination.py`, `tools/`, `_utils/_httpx.py`. These appear
  only when the API needs them (pagination and JSONL) or when the customer wrote them.
- `_utils/` holds `_compat _datetime_parse _json _logs _proxy _reflection _resources_proxy _streams _sync _transform
  _typing _utils` everywhere, plus `_path` in A and O.
- `lib/` is an empty directory with a `.keep` file on a stock SDK (`I lib/.keep@12b6674`).
- `_version.py` is two lines: the package title, and a version string with a release-please marker comment
  (`I _version.py:3-4@12b6674`).
- None of the three has a module-level singleton client or a `_module_client.py`.

`types/` holds one file per model or params type, in snake case. `types/__init__.py` re-exports every public name
with the `X as X` form. Models shared across resources go in `types/shared/`. Namespaced resources get nested
directories. `resources/` holds one module per resource, a directory per resource that has sub-resources, and
`resources/__init__.py` re-exports six names per resource (sync, async and four wrapper classes).

`tests/`: `api_resources/` mirrors `resources/`, then `conftest.py`, `utils.py` and one test file per core module
(`test_client test_models test_qs test_files test_response test_streaming test_transform test_utils/` and others).
A adds `lib/` and `decoders/`. I and O lack `test_legacy_response.py`.

`scripts/`: `bootstrap format lint mock test` and `utils/ruffen-docs.py`. A adds `detect-breaking-changes` and
`utils/upload-artifact.sh`. `bin/` holds `check-release-environment` and `publish-pypi`.

`.github/workflows/`:

| Repo | Workflows |
|---|---|
| A | `ci claude create-releases detect-breaking-changes publish-pypi release-doctor` |
| I | `ci publish-pypi release-doctor` |
| O | `ci publish-pypi release-doctor release-please stlc-promote stlc-sync` |

O's last three belong to a staging and production repository pair. They are gated on the `-python-staging` repo
name (`O .github/workflows/stlc-sync.yml:91@b90fe1f`) and keep the two trunks in step. They are plumbing for the
hosted workflow, not SDK output.

`release-please-config.json` is the same in all three except the `extra-files` path and the schema host (A and I use
`stainless-api/release-please`, O uses `googleapis/release-please`, `A release-please-config.json:5@40155da`).
Settings: release type `python`, a `v` tag prefix, no component in the tag, `prerelease` versioning,
`bump-minor-pre-major`, and the PR title `release: ${version}` (lines 6 to 13 and 62). Changelog sections
feat, fix, perf, revert, chore, docs, style, refactor and build are visible, and test and ci are hidden.

`.stats.yml` (A, I): `configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash`, `config_hash`
(`A .stats.yml:1-4@40155da`). O has only the endpoint count. `scripts/mock` reads the spec URL from this file.

### 2. pyproject.toml

Build backend: `hatchling==1.26.3` plus `hatch-fancy-pypi-readme` (`A pyproject.toml:96-97@40155da`, same in I, O).
The readme is dynamic: fragments rewrite relative links to absolute GitHub links. The wheel packages
`src/<pkg>`, and the sdist adds config files, `bin`, `examples`, `src` and `tests`.

| Dependency | A | I | O |
|---|---|---|---|
| httpx | `>=0.25.0, <1` | `>=0.23.0, <1` | `>=0.23.0, <1` |
| pydantic | `>=1.9.0, <3` | same | same |
| typing-extensions | `>=4.14, <5` | `>=4.10, <5` | `>=4.14, <5` |
| anyio, distro | `>=3.5.0, <5`, `>=1.7.0, <2` | same | same |
| sniffio | unpinned | unpinned | unpinned |

A adds `jiter` and `docstring-parser` for its helpers (`A pyproject.toml:18-19@40155da`). `requires-python` is `>= 3.9`
in all three, classifiers run 3.9 to 3.14, and the package is marked `Typing :: Typed`. The licence differs per
customer. Extras: `aiohttp = ["aiohttp", "httpx_aiohttp>=0.1.9"]` is generated everywhere (`A pyproject.toml:42@40155da`).
A also has customer extras (`vertex`, `aws`, `bedrock`, `mcp`). No `websockets` or `standardwebhooks` extra
exists in any repo.

Tool settings are the same text in all three apart from the package name:

- pytest: `testpaths=["tests"]`, `--tb=short -n auto`, `xfail_strict`, `asyncio_mode="auto"`, a session-scoped loop,
  and `filterwarnings=["error"]` (`A pyproject.toml:136-139@40155da`).
- pyright: `strict`, Python 3.9, `reportImplicitOverride`, with private-usage and import-cycle checks off. Pinned to
  `1.1.399`. mypy is pinned to `1.17` with strict-style flags, and it skips `_files.py`, `_dev` and `tests`.
- ruff: line length 120, `target-version="py38"` although the package needs 3.9 (`A pyproject.toml:227-229@40155da`),
  grouped output, docstring code formatting. It lints `I, B, F401, FA102, E722, ARG, T201, T203, TC004, TID251`,
  ignores `B006`, bans `functools.lru_cache` (use `_utils.lru_cache`, `A _utils/_utils.py:398@40155da`), and sorts
  imports by length (`length-sort`, lines 272-273), with three more isort keys on lines 274-275 (see the
  2026-11-13 update in [part 3](python-output-observed-v1-3.md)).
- Dev dependencies: pyright, mypy, respx, pytest, pytest-asyncio, ruff, time-machine, dirty-equals, rich,
  pytest-xdist, importlib-metadata. Rye adds `nox`. A adds `boto3-stubs`, `inline-snapshot`, `griffe` and
  `http-snapshot` for its custom tests.

**Rye form (I, O).** A `[tool.rye]` table with `managed=true` and a `dev-dependencies` list (`I pyproject.toml:46@12b6674`),
a `[tool.rye.scripts]` table (line 64), and `requirements.lock` plus `requirements-dev.lock`. The Pydantic v1 run is a
nox session that installs `pydantic<2` (`I noxfile.py:1-9@12b6674`).

**uv form (A).** `[tool.uv]` with `managed=true` and `required-version=">=0.9"` (`A pyproject.toml:54@40155da`), a
`conflicts` block between the `pydantic-v1` and `pydantic-v2` groups and the `mcp` extra (line 57), dependency groups for
dev and the two Pydantic majors, a committed `uv.lock`, and a `requirements-dev.lock` exported by `scripts/bootstrap`.

What picks Rye or uv is not decidable from the pins: A moved in mid-2025 and O, the newest edition, is still on Rye.
For stainlex the safe reading is that uv is the current direction and Rye is legacy that is still emitted.
UNCONFIRMED whether it is a config option.

### 3. Client (`_client.py`)

**Classes.** A sync class and an async class (`Anthropic(SyncAPIClient)`, `AsyncAnthropic(AsyncAPIClient)`), then the
aliases `Client` and `AsyncClient` at the end of the file (`A _client.py:657-659@40155da`, `I _client.py:588-590@12b6674`).
The names come from the customer's configured client name (`Isaacus`, `OnebusawaySDK`).

**Resources.** Each resource is a `@cached_property` that imports its class inside the property body, with
`TYPE_CHECKING` imports at the top. The client also has `with_raw_response` and `with_streaming_response` properties
(`A _client.py:143@40155da`) that return aggregate wrapper classes (`:533` and `:595`), which build each resource's wrappers.

**Constructor.** All arguments are keyword-only: the auth option or options (A has two schemes, so it has `api_key` and
`auth_token`), `base_url`, `timeout` (default `not_given`), `max_retries` (default `DEFAULT_MAX_RETRIES`),
`default_headers`, `default_query`, `http_client`, and `_strict_response_validation` (`A _client.py:62@40155da`). The
docstring says which environment variables are read.

**Environment variables.** The key variable is `<PKG>_API_KEY` and the URL variable is `<PKG>_BASE_URL`. O differs:
`ONEBUSAWAY_API_KEY` for the key (`O _client.py:146@b90fe1f`) but `ONEBUSAWAY_SDK_*` for the URL and the custom headers
(`:158`), so the key variable is configured separately. The log level is `<PKG>_LOG` (`I _utils/_logs.py:17@12b6674`).

**Missing credentials.** A required key raises the package's own error at construction (`I _client.py:76-80@12b6674`,
`O _client.py:146-150@b90fe1f`). When credentials are optional (A has two optional schemes), `_validate_headers` raises a
`TypeError` unless a credential or an explicit `Omit()` for that header is present (`A _client.py:185@40155da`).

**Base URL.** A hard-coded fallback string in the constructor (`A _client.py:103@40155da`, `I _client.py:86@12b6674`,
`O _client.py:156@b90fe1f`). No `environments` mapping appears in any repo. A trailing slash is always enforced
(`A _base_client.py:404@40155da`).

**Auth headers.** The `auth_headers` property merges one dict per scheme (`A _client.py:157-168@40155da`). A bearer
scheme gives `Authorization: Bearer <key>` (`I _client.py:146@12b6674`) and an API-key header scheme gives `X-Api-Key`
(A). O sends its key as a query parameter by overriding `default_query` (`O _client.py:378-386@b90fe1f`), with a
`_get_api_key_query_param` hook (`:439`).

**Default headers.** The base defaults, then `X-Stainless-Async` (`"false"` for sync, `async:<library>` from sniffio
for async, `A _client.py:179,419@40155da`), then fixed customer headers (A adds `anthropic-version`, line 180), then
the custom headers.

**`copy` and `with_options`.** `with_options = copy` (`A _client.py:251@40155da`). The signature repeats the
constructor options plus `set_default_headers` and `set_default_query`. The `set_*` forms are mutually exclusive with
their `default_*` partners and raise `ValueError`. Values fall back with `x or self.x`, and the `http_client` is reused
so copies share one pool.

**Query format.** The base client returns a default `Querystring()`. A overrides it with `array_format="comma"`
(`A _client.py:152-153,392-393@40155da`). The choice is per API, see topic 11 in part 2.

**Status errors.** `_make_status_error` maps a code to a class, ending in `APIStatusError` (see topic 9). The stock mapper
is at `I _client.py:209-237@12b6674`.

A-only on the class: the legacy prompt constants (`A _client.py:59@40155da`), which are customer config.

### 4. The base client (`_base_client.py`, tier 2)

**Structure (A).** `PageInfo` (123), `BasePage` (174), `BaseSyncPage` (235), `AsyncPaginator` (284), `BaseAsyncPage` (323),
`BaseClient` (368), `_DefaultHttpxClient` (842), `SyncAPIClient` (914), `AsyncAPIClient` (1552), `make_request_options`
(2090), `ForceMultipartDict` (2127) and `get_platform` (2156). All `@40155da`. The file is not bannered, so these are
quoted as the shared runtime, with I and O as corroboration.

**Constants** (`_constants.py`, bannered): the raw-response header name, the cast-override header name, 2 retries, a
0.5 s first delay and an 8 s cap. The timeout and pool size are customer-tunable. Stock output has a 60 s timeout
with a 5 s connect, and 100 connections with 20 kept alive (`I _constants.py:6-11@12b6674`). A has 600 s and 1000 with
100 (`A _constants.py:8-11@40155da`). The retry constants (2 retries, 0.5 s, 8 s) are the same in A and I (`A _constants.py:10,13-14@40155da`). The README template reads the same constant, so its "1 minute" text follows it.

**Retries** (`A _base_client.py:745-840@40155da`). I and O have the same logic at `_should_retry` (`I _base_client.py:771@12b6674`, `O _base_client.py:775@b90fe1f`), the `retry-after-ms` read (`I :725`, `O :729`), the jitter line (`I :767`, `O :771`) and the loop (`I :984`, `O :988`).

- A request is retried on a timeout, on any other transport error, and when `_should_retry` (`:803`) says so. An
  `x-should-retry` header forces the answer. Otherwise 408, 409, 429 and any status of 500 or more retry.
- The delay reads `retry-after-ms` first (`:757`), then `retry-after` in seconds, then an HTTP date. A value in the range
  above 0 and up to 60 is used as is. Otherwise the delay is `min(0.5 * 2**n, 8.0)` times a jitter of `1 - 0.25 * random()`
  (`:799`), so jitter only shortens it, and the code comment about plus or minus does not match the code.
- The loop is `range(max_retries + 1)` (`:1057` sync, `:1697` async). A `None` for `max_retries` raises `TypeError` in the
  constructor (`:399`). On exhaustion the error is `APITimeoutError`, `APIConnectionError` or the status error.

**Request building.** `_build_request` (`:490`) merges `extra_json` into a mapping body (anything else raises
`RuntimeError`), merges default and per-call query, drops `Content-Type` for GET, and serialises JSON with
`openapi_dumps` (`:578`). It supports a raw `content=` body that excludes `json_data` and `files`. For multipart it drops
the JSON content type so httpx writes the boundary, and `ForceMultipartDict` forces multipart when there are no
files. Underscores in a host name are replaced for SNI (`:562`).

**Headers** (`_build_headers`, `:440`).

- Platform headers, cached: `X-Stainless-Lang: python`, package version, OS, architecture, runtime, runtime version
  (`A :724,2199@40155da`; I and O build the same six headers, `I _base_client.py:2055-2062@12b6674`, `O _base_client.py:2059-2066@b90fe1f`). The async client resolves them off the event loop because it can do blocking IO.
- `User-Agent` is `<Client>/Python <version>`.
- `x-stainless-retry-count` is the retry number, unless the caller set or omitted it (`A :463-464@40155da`, `I :450-451@12b6674`, `O :450-451@b90fe1f`), and
  `x-stainless-read-timeout` is the effective read timeout when it is not None (`A :465-470`, `I :452-457`, `O :452-457`). `x-stainless-timeout` is A only.
- A key `stainless-python-retry-<uuid>` is generated once per non-GET request (`:839`) but is sent only when
  `_idempotency_header` is set (`:456`), and in all three repos it is `None` (`:396`, `I _base_client.py:391@12b6674`).
  So no idempotency header is ever sent. How the header name is configured is UNCONFIRMED.

**Timeouts.** The constructor takes a float, an `httpx.Timeout` or `None`. When none is given and a custom
`http_client` carries a non-default timeout, that one is adopted.

**HTTP clients.** `DefaultHttpxClient` and `DefaultAsyncHttpxClient` (`:842`, `:1457`) set timeout, limits and
`follow_redirects=True`. A also builds a transport with TCP keep-alive options (`:851-860`) and proxy mounts from the
environment. `DefaultAioHttpClient` wraps `httpx_aiohttp` and raises `RuntimeError` naming the `aiohttp` extra when it is
missing. The sync wrapper closes the client in `__del__`, and the async wrapper schedules `aclose`.

### 5. Models and params

**Models** (`_models.py`, tier 2, 918 lines in A). `BaseModel` has `extra="allow"` and `defer_build` driven by the
`DEFER_PYDANTIC_BUILD` env var, default true (`A _models.py:97-110@40155da`, `I _models.py:97-110@12b6674`, `O _models.py:107-120@b90fe1f`). `scripts/test` sets it false. The Pydantic
v1 and v2 split is `PYDANTIC_V1 = pydantic.VERSION.startswith("1.")` (line 20 of `_compat.py` in all three) with shims for
`model_copy`, `model_dump` and `model_parse` (`A _compat.py:122-175@40155da`, `I _compat.py:122-162@12b6674`, `O _compat.py:122-169@b90fe1f`). `construct()` (`A :211`, `I :195`, `O :205`) builds nested models
without validation, and that is the default response path. `validate_type` runs only under strict validation. Public
helpers are `to_dict` (`A :129`, `I :113`, `O :123`) and `to_json` (`A :167`, `I :151`, `O :161`), whose flags default to `use_api_names` and `exclude_unset`.
Aliased fields read as `snake_case: T = FieldInfo(alias="camelCase", default=None)`
(`O types/agency_retrieve_response.py:27@b90fe1f`). Discriminated unions use `Annotated[Union[...],
PropertyInfo(discriminator="...")]` built through `DiscriminatorDetails` (`A _models.py:626@40155da`, `I :610`, `O :690`). `_request_id` on
top-level models is A's own addition (A-only, custom).

`FinalRequestOptions` is a Pydantic model with the fields `method url params headers max_retries timeout files
idempotency_key post_parser follow_redirects content json_data extra_json` (`A _models.py:856@40155da`). I and O have the matching input type (`I :794`, `O :874`), but the field list was read in A only. The public
per-call subset is the `RequestOptions` TypedDict (`A _types.py:117`, `I _types.py:116`, `O _types.py:119`).

**Types** (`_types.py`). `NotGiven` with the `not_given` instance and the legacy `NOT_GIVEN` alias (`A _types.py:128,158@40155da`, `I :127,157`, `O :130,160`),
`Omit` with `omit` (`A :161`, `I :160`, `O :163`), both falsy. `Headers = Mapping[str, str | Omit]` (`A :196`, `I :195`, `O :198`). File types are `FileTypes`, a
content value or a tuple of name, content, type and headers (`A :69`, `I :68`, `O :71`). Raw uploads use `BinaryTypes` (`A :66`, `I :65`, `O :68`). `NoneType`
is exposed for `cast_to=NoneType` (`I _types.py:104-105@12b6674`). `SequenceNotStr` stops a bare `str` being accepted where
a list of strings is wanted.

**Params.** `TypedDict(total=False)` with `Required[...]` for required keys. A wire name that differs is expressed
as `Annotated[T, PropertyInfo(alias="wireName")]` (`O types/arrival_and_departure_retrieve_params.py:13@b90fe1f`).
`PropertyInfo` takes `alias`, `format`, `format_template` and `discriminator`, and `PropertyFormat` is `iso8601`,
`base64` or `custom` (`A _utils/_transform.py:41-44@40155da`). `maybe_transform` (`:78`) and `async_maybe_transform` (`:284`)
walk the TypedDict to rename keys and format dates and base64. A header can be declared as a param and sent as a
header: A's `betas` param is joined by commas into `anthropic-beta` (`A resources/models.py:48,78@40155da`).

**Enums.** An inline `Literal[...]`. A named enum is a `TypeAlias` module (`A types/model.py:8@40155da`), and an
extensible one is `Union[Literal[...], str]`. A nullable optional field is `Optional[T] = None`, and an open object is
`Dict[str, object]`.

**File naming under `types/`.**

| Kind | File | Class |
|---|---|---|
| Response model | `<snake>.py` | `<Pascal>` (`A types/text_block.py:12@40155da`) |
| Per-endpoint response | `<resource>_<method>_response.py` | `<Resource><Method>Response` (`O types/agency_retrieve_response.py`) |
| Nested inline object | same file | the path concatenated (`...ResponseData`, `...ResponseDataEntry`), all in `__all__` |
| Method params | `<resource>_<method>_params.py` | `<Resource><Method>Params` |
| Reused schema as request body | `<name>_param.py` | `<Name>Param` (`A types/text_block_param.py:14@40155da`), beside the response model |
| Streaming split | the params file | `...Base`, `...NonStreaming`, `...Streaming`, and a `Union` of the last two (`A types/completion_create_params.py:26-136@40155da`) |
| Shared across resources | `types/shared/` | for example `References`, `ResponseWrapper` in O |

Method names in file names come from the Stainless method name (`create`, `retrieve`, `list`), not the HTTP verb.
Deprecated aliases stay as `TypeAlias` lines with a docstring string (`A types/completion_create_params.py:104-133@40155da`).

---

### UNCONFIRMED list

Each item says what is unknown and where it came from. Topics 6 to 14 are in [part 2](python-output-observed-v1-2.md).

1. What decides Rye over uv for a new SDK (topic 2). A 2026-created SDK would settle it.
2. How the idempotency header name is set (topic 4). `_idempotency_header` is `None` in all three.
3. Whether A's SSE event dispatch is generator output or a retained patch, and whether the JSONL decoder is emitted
   automatically (topics 7 and 14). The banner is not conclusive for a file that was edited afterwards.
4. The shape of generated `environments`, webhooks and websockets (topics 3 and 10). No pinned repo has any of them.
5. Offset and limit page classes (topic 8). Only A has pagination, and only token, cursor and id-based pages.
6. Why O has `src/open_transit/` and why its `.stats.yml` lacks a spec URL (topic 1). A rename leftover is likely.
7. Which config option controls the `Resource` class suffix (topic 6). I and O have it and A does not.
8. Whether A's unmapped 503 and 504 error classes are intended (topic 9).
9. Where the environment variable prefix comes from (topic 3). O mixes `ONEBUSAWAY_API_KEY` and `ONEBUSAWAY_SDK_*`.
10. Whether the tier-2 runtime files, which have no banner, may count as evidence. This is a rule question for the
    user, not an observation. See "What counts as generated" above.

<!-- source: 03-stainless-reference/reference-sdks-v1.md -->

## Phase 2 reference SDKs

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless. Phase 2 adds Python and
Go output, and it needs real Stainless-generated SDKs to compare against. This page records which public SDKs were
chosen as reference fixtures, which were rejected and why, what the `.stats.yml` file proves, and what is still
unconfirmed.

**Sources.** Everything comes from recon R1 (read-only, decision D97), run on 2026-11-10 with the GitHub API,
HTTP HEAD requests and the Wayback CDX index. The repositories above were read at the pinned commits below. All were
retrieved 2026-11-10. Nothing cloned during the recon was executed. The choice is
[D103](../06-decisions/decision-log-phase-2.md) item 1 (design §3.2 of the M4 design). Anything not directly
observed is marked **UNCONFIRMED**.

**Pins.** The `reference.json` files that record these pins land with task 303, at
`test/reference/<fixture>/reference.json`. They do not exist yet, so the path is plain text here, not a link. Until
then this page is the only record, and it is taken from R1's SHAs.

### 1. The fixture table

Eight fixtures: three Python, four Go, and one surface-only reference. Go **v1** and **v2** name the generated
surface, not the module path. v1 is `field.go` with `param.Field[T]` and the `F`, `Null` and `Raw` helpers, and no
`packages/param`. v2 is `packages/param` and `packages/respjson` with `param.Opt[T]`. The `/vN` module suffix does
not predict the surface: anthropic-sdk-go at the pin is module v1.x yet already v2-surface.

| Fixture | Language and surface | Pin | Role | Spec | Config pairing evidence |
|---|---|---|---|---|---|
| anthropic-sdk-python | Python, uv | v0.90.0 `40155dac9afd9a8ae5d2bb70e1269a2c2671026e` | Parity | Archived on Wayback, SHA-256 verified | No public config; derived. Same `config_hash` as anthropic-sdk-typescript 0.85.0 |
| isaacus-python | Python, Rye | `12b6674c5e050a83614c4f50fd0a6f848747aa94` (2026-02-05, between tags) | Adoption | `isaacus-dev/openapi@7055efce`: MD5 `8343f878...` equals `openapi_spec_hash`; SHA-256 `a9cacf65...` equals the URL hash | MD5 of `config/stainless.yaml@4d7631bd25f78e3cec9c9fcb73731ed8f4129206` (`9040e735...`) equals `config_hash`; byte-identical to the already pinned config. The only fully verified triple |
| OneBusAway python-sdk | Python, Rye | v1.31.0 `b90fe1f15304f94c8af9ef80c489d118039b48c4` (2026-08-23) | Adoption | `OneBusAway/sdk-config` `stainless/openapi.yml` | Date only: `sdk-config@c42d3d0a` (2026-08-23 07:01 UTC) precedes the SDK commit at 07:12. The SDK `.stats.yml` has no hashes. UNCONFIRMED |
| anthropic-sdk-go | Go v2 | v1.31.0 `80df704eaf3b37a240e52bd22a46096637c6e2d7` | Parity | The same archived spec | Derived; same `config_hash` as the Python pin |
| hypeman-go | Go v2 | v0.21.0 `8dd4897f39b16acbdbbfe1d72bfcd15a467719c8` (2026-07-28) | Adoption, with real hand-written `lib/` | `kernel/hypeman@ebac6953`: `openapi.yaml` MD5 equals `openapi_spec_hash` | MD5 `6c3d12df...` of `stainless.yaml@ebac695358a148ecf83102e35a4311b9a358f33e` equals `config_hash`. Exact. The already pinned `kernel/hypeman` revision `8e3604ed` is later and matches no SDK, so `ebac6953` is a new fixture revision |
| OneBusAway go-sdk | Go v1 | v1.16.0 `f279718bf2808d8b49ca2d25869fc4aa97094c5a` (2026-08-23) | Adoption | As the Python row | Date only (go-sdk commit 07:11 follows the config at 07:01). UNCONFIRMED |
| knock-go | Go v1 | v1.5.0 `4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac` (2025-06-06) | Surface reference | Spec UNCONFIRMED | `knocklabs/docs@7f0146cf` (2025-05-15) MD5 `2ae8965d...` equals `config_hash` for knock-go v1.1.0 to v1.5.0 |
| openai-python | Python | v2.54.0 `03b3ec474241fe3a73c4818dc6b886da28faaf91` (2026-08-11) | Surface only, no parity claim | Not reproducible | None |

#### Facts that shaped the choices

- **One spec serves three languages.** The Anthropic spec hash `04225437...c83cc9` appears in the `.stats.yml` of
  both anthropic-sdk-python (commit `c78eef7e`, first tagged in v0.90.0) and anthropic-sdk-go (commit `7c42ca9b`,
  first tagged in v1.31.0). Both also carry the same `configured_endpoints` (34), `openapi_spec_hash`
  (`cae9199a...`) and `config_hash` (`fcc34074...`) as anthropic-sdk-typescript. So one spec plus one derived config
  gives parity in TypeScript, Python and Go.
- **The next releases are not usable.** Python v0.91.0 and Go v1.32.0 keep the spec hash but add hand-written Bedrock
  code. The releases before (0.89.0 and 1.30.0) and after (0.92.0 and 1.33.0) carry other specs.
- **The Wayback copy is gzip-compressed.** The capture `20261016214042` is a 70,813-byte gzip body that decodes to
  730,666 bytes, and its SHA-256 equals the hash above. The live bucket returns 404. The fetcher must therefore
  decode content-encoding.
- **The openai-python row exists because of D103 item 1.** It is the last Stainless-era release (the repository moved
  to Castiron on 2026-08-12). It is read for webhooks, WebSockets and multiple environments, and every file read
  must pass the design's provenance rule.

### 2. Rejected or deferred

| Candidate | Reason |
|---|---|
| lithic-python, lithic-go | Spec not recoverable (0 of 12 sampled spec URLs on Wayback, bucket 404) and no config. They stay read-only surface references (lithic-go has the clearest Go v1 surface) |
| openai-go, and openai-python beyond v2.54.0 | Generated by Castiron since 2026-08-12. The Stainless-era spec (`31fcc3c9...`) was not found in public `openai-openapi` history (9 commits checked), the bucket returns 404 and Wayback has no capture |
| kernel-python-sdk, kernel-go-sdk | No public spec or config for the main API |
| hypeman-python | Three `.stats.yml` commits and no hashes |
| lightspark grid | Only Kotlin and JS SDKs exist |
| scale-agentex-python | The config (changed 2026-09-25) is newer than the SDK's last `.stats.yml` (2026-09-21); hand-edited tree; Python 3.11 or later |
| sdk-python-apollo | One endpoint, hand edits after generation, and the config MD5 differs from `config_hash`. Useful only as a negative adoption test |
| stainless-v0, pet-store and other pinned configs | No Python or Go SDK repositories found. Not exhaustively searched for the configs not listed |

R1 also listed knock-python v1.5.0 and openmrp-go v0.36.0 as optional extras. They are not in the fixture set:
knock-python duplicates knock-go, and openmrp's spec is not public.

### 3. What `.stats.yml` proves

- **`config_hash` is the MD5 of the raw Stainless config bytes.** Checked against the isaacus config (equals
  `config_hash` at `12b6674c`), 28 revisions of the kernel/hypeman config, and a knocklabs/docs revision.
- **`openapi_spec_hash` is the MD5 of the source spec file.** Checked for isaacus and kernel/hypeman.
- **The hash inside `openapi_spec_url` is the SHA-256 of the transformed spec.** It equals the raw in-repo SHA-256
  for isaacus and Anthropic. It does not for kernel/hypeman (raw `869867b6...` against URL `eb4f6a68...`), so
  hypeman's spec identity rests on the MD5 alone.
- **The stlc migration thins the file.** After a repo moves to the newer stlc workspace layout (OneBusAway
  2026-08-11, isaacus 2026-08-23, agentex 2026-09-21, lithic and kernel in 2026-10), `.stats.yml` is the single line
  `configured_endpoints: N`. There is no spec URL and no `config_hash`, so pairing is by date and commit proximity
  only. Commits before the migration keep the hash keys.
- **Public stlc workspace layouts exist.** scaleapi/scale-agentex keeps `stainless/` with the config, a
  `workspace.json` (keys `openapi_spec`, `stainless_config`, `output_path`) and `custom-code/<lang>/`.
  OneBusAway/sdk-config keeps the spec, config and per-language `custom-code` JSON snapshots in one repo. Lithic has
  a public commit recording an unresolved custom-code conflict (2026-10-20), so conflict states occur in real repos.
  This matters for `adopt`.

### 4. UNCONFIRMED

- Lithic latest-release SHAs, and the custom code and config of kernel-python and kernel-go.
- Byte equivalence of the OneBusAway (Python and Go) spec and config with the SDK commit: the stlc-era stats carry
  no hashes. The same holds for open-mrp, and for the knock spec, whose hash was not reproduced in the docs repo.
- Wayback coverage of any non-Anthropic spec (sampled: hypeman 0 of 8, lithic 0 of 12, isaacus, knock and openai
  0 of 1 each).
- Whether an OpenAI spec exists publicly (9 commits checked).
- Whether hypeman-go's `lib/` is tracked by stlc as custom code or is plain hand-written code (only file names were
  inspected).

### 5. Appended 2026-11-10: second-tag pins (M6 task 531)

Four more fixtures, each a second tag of a reference SDK whose method list differs from the main pin by removed
methods, are pinned for the surface-diff tests: `anthropic-sdk-typescript-0.32.1`, `anthropic-sdk-python-0.40.0`,
`anthropic-sdk-go-0.2.0-alpha.5` and `openai-python-1.65.0`, each under `test/reference/`. They hold `api.md`,
`.stats.yml` where present and `scripts/` only. The breaks and their evidence are in
[breaking-change workflows observed](breaking-change-observed-v1.md), section 6.

---

### Dated append, 2026-11-10 (M7 task 600)

This page is superseded by [reference SDKs v2](reference-sdks-v2.md), which adds three TypeScript pins, the
public-branch check and the real hypeman revisions. Shortfall recorded under controller ruling ON-12: after the task
600 search, tier A (both hashes verified) stands at TypeScript 3, Python 1 (isaacus-python) and Go 1 (hypeman-go).
The Anthropic fixtures are tier B and not counted. The candidates rejected, and why, are in v2 §3.

<!-- source: 03-stainless-reference/reference-sdks-v2.md -->

## Phase 2 reference SDKs (v2)

This page carries every row of [v1](reference-sdks-v1.md) and adds what M7 task 600 found: the TypeScript pins, the
public-branch check for every adoption fixture, the real `kernel/hypeman` revisions after `ebac6953`, one stlc
snapshot, the rejections, and the qualifying count per language. v1 is superseded by this page and its text is
unchanged. Where v1 and v2 disagree, v2 holds.

**Sources.** Pinned, read-only reads (decision D97) on 2026-11-10: the GitHub REST API, `raw.githubusercontent.com`
at pinned SHAs, and GitHub code search to find public configs. Nothing downloaded was executed. A hash is called
**verified** only where this task computed it from the bytes and compared it with the SDK's `.stats.yml`. Anything
not observed is **UNCONFIRMED**.

### 1. Qualifying fixtures per language

A fixture **qualifies** when both hashes hold: the MD5 of the config equals `.stats.yml` `config_hash`, and the spec
hash is verified (the MD5 of the source spec equals `openapi_spec_hash`; the fetcher also pins its SHA-256). That is
tier A. The two Anthropic rows are tier B (derived config) and are counted for check 1 only.

| Language | Qualifying fixtures (tier A) | Count | Tier B, not counted |
|---|---|---|---|
| TypeScript | isaacus-typescript `3c85fd30`, hypeman-ts `22f83f9d`, grid-js-sdk `f876a478` | **3** | anthropic-sdk-typescript 0.85.0 |
| Python | isaacus-python `12b6674c` | **1 (shortfall of 2)** | anthropic-sdk-python v0.90.0 |
| Go | hypeman-go v0.21.0 | **1 (shortfall of 2)** | anthropic-sdk-go v1.31.0 |

**Shortfall (controller ruling ON-12).** After the search in sections 3 and 6, Python and Go each stay at 1. The
candidates rejected, and why, are in section 6. Two Python SDKs would qualify on both hashes
(honcho-python-core and lumaai-python) but their config repositories declare no licence, and a config is committed
only under a redistributable licence ([M1a plan](../07-implementation/phase-1/m1a-config-plan-v1.md)). They would
bring Python to 3 if the controller approves a fetch-only config pin (nothing committed). No Go SDK reaches both
hashes besides hypeman-go.

### 2. The fixture table

v1 rows first (v1 text is the source for them; v2 adds the tier and branch columns), then the new rows.

| Fixture | Language, surface | Pin | Tier | Branches public at the pin | Role |
|---|---|---|---|---|---|
| anthropic-sdk-typescript | TS | 0.85.0 (`43686025`) | B | not checked: parity fixture, not adoption | Parity (M4) |
| anthropic-sdk-python | Python, uv | v0.90.0 `40155dac9afd9a8ae5d2bb70e1269a2c2671026e` | B | not checked: parity fixture | Parity |
| isaacus-python | Python, Rye | `12b6674c5e050a83614c4f50fd0a6f848747aa94` | A | yes (§4) | Adoption |
| OneBusAway python-sdk | Python, Rye | v1.31.0 `b90fe1f15304f94c8af9ef80c489d118039b48c4` | C | no, layout constructed (§4) | Adoption |
| openai-python | Python | v2.54.0 `03b3ec474241fe3a73c4818dc6b886da28faaf91` | surface only | not checked | Surface only |
| anthropic-sdk-go | Go v2 | v1.31.0 `80df704eaf3b37a240e52bd22a46096637c6e2d7` | B | not checked: parity fixture | Parity |
| hypeman-go | Go v2 | v0.21.0 `8dd4897f39b16acbdbbfe1d72bfcd15a467719c8` | A | yes (§4) | Adoption, real `lib/` |
| OneBusAway go-sdk | Go v1 | v1.16.0 `f279718bf2808d8b49ca2d25869fc4aa97094c5a` | C | no, layout constructed (§4) | Adoption |
| knock-go | Go v1 | v1.5.0 `4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac` | D (spec not reproduced) | yes (§4) | Surface reference |
| **isaacus-typescript** | TS | `3c85fd30eb6909ad0a123dbf2276191e25c9cdaf` (2026-02-05) | **A** | yes (§4) | Adoption |
| **hypeman-ts** | TS | `22f83f9dc277e42fbe309c3672d4c621ec8bc069` (2026-04-08) | **A** | yes (§4) | Adoption |
| **grid-js-sdk** | TS | `f876a47852a0fdfba0aee529c19a928edc37f01f` (2026-02-05) | **A** | yes (§4) | Adoption |

v1 §5 (appended by M6 task 531) adds four second-tag pins (`anthropic-sdk-typescript-0.32.1`, `anthropic-sdk-python-0.40.0`,
`anthropic-sdk-go-0.2.0-alpha.5`, `openai-python-1.65.0`). They serve the surface-diff tests only, carry no spec or config
pairing, and are not counted in section 1.

New fixtures sit at `test/reference/isaacus-typescript-3c85fd30/`, `hypeman-ts-22f83f9d/` and
`grid-js-sdk-f876a478/`, each with a `reference.json` the fetcher verifies. All three SDKs are Apache-2.0 or MIT
licensed repositories whose configs and specs are also under MIT or Apache-2.0.

#### The new pins and the hashes they carry

Each row compares bytes computed here with the SDK commit's `.stats.yml` (`configured_endpoints` in brackets).

| SDK commit | `config_hash` (MD5 of config) | Config source | `openapi_spec_hash` (MD5 of spec) | Spec source |
|---|---|---|---|---|
| isaacus-typescript `3c85fd30` [5] | `9040e7359f066240ad536041fb2c5185` | `isaacus-dev/openapi@4d7631bd`, byte-identical to the pinned `isaacus-dev-openapi` fixture; nothing added | `8343f878342e9d128695b85fecb93dc5` | `isaacus-dev/openapi@7055efce` `openapi.yaml`, SHA-256 `a9cacf65...` (the same spec as isaacus-python `12b6674c`) |
| hypeman-ts `22f83f9d` [52] | `d81afc6f4fabf65fc9291db9ddd79f87` | `kernel/hypeman@9f6b1712` `stainless.yaml`: new fixture `kernel-hypeman-9f6b1712` | `647ddb91aa6aca7034f2015071c30ce6` | `kernel/hypeman@9f6b1712` `openapi.yaml`, SHA-256 `52bc64e8...` (same commit as the config) |
| grid-js-sdk `f876a478` [43] | `c90ff9ebd07b8929e3dd398202a41333` | `lightsparkdev/grid-api@30fbd622` `.stainless/stainless.yml`: new fixture `lightsparkdev-grid-api-30fbd622` | `7a612504fbf15851804e7d1395a59cde` | `lightsparkdev/grid-api@30fbd622` `mintlify/openapi.yaml` (the `workspace.json` of the grid-api commit `e8dea1c4` names `../mintlify/openapi.yaml`), SHA-256 `9e0fa174...` (same commit as the config) |

Facts found on the way:

- **The URL hash of a hypeman spec is not usable** (v1 §3), so hypeman-ts rests on the MD5.
- **hypeman-ts has 36 more `.stats.yml` commits whose config and spec hashes both match a `kernel/hypeman`
  revision.** Their committer dates are mostly 2026-03-28 (a history rewrite), so the SDK date does not order them.
  After 2026-04-17 the file is hash-free, so the pin cannot be advanced to the `ebac6953` config era.
- **grid-js-sdk spec lives in `mintlify/openapi.yaml`**, not the repository root `openapi.yaml`; the root file
  matches no hash.
- **Two config fixtures were added, not four.** The isaacus config is byte-identical to the existing fixture, and
  the `ebac6953` and `7f0146cf` configs were already pinned by M4.

### 3. Evidence that rejects or limits a candidate

Task step 1 (TypeScript) and step 2 (Python and Go). "Matches" means the MD5 of some revision of the config's own
path equals the `config_hash` of an SDK commit.

| Candidate | Finding | Result |
|---|---|---|
| knock-node (TS) | `config_hash 2ae8965d...` matches the pinned `knocklabs-docs-7f0146cf` on all 37 inspected commits. The six spec hashes of v1.1 to v1.5 (`3740dc4d`, `ff864d7f`, `e0f6dd3a`, `e0fe11d0`, `f4c27128`, `1406cf9a`) appear in none of the 93 revisions of `data/specs/api/openapi.yml` | Tier D. Spec not reproducible, so it does not qualify. Same cause as knock-go |
| inbound-typescript-sdk (TS) | Its four `config_hash` values match none of the 8 revisions of `inboundemail/inbound` `stainless.yml` (the earliest is 2025-12-09; the SDK hashes start 2025-12-04 and one is 2026-01-10) | Rejected: no config revision matches |
| tambo typescript-sdk (TS) | Four `config_hash` values; the config path `stainless/openapi.stainless.yml` has one revision (`612a19eb`) that matches none | Rejected: no config revision matches |
| lightswitch (TS) | `.stats.yml` carries only `configured_endpoints` (7, Feb 2025), no hashes | Rejected: nothing to verify |
| inbound-python, inbound-golang-sdk | Hand-written: no `.stats.yml` anywhere in their history, and `inbound-python` is a TypeScript package | Rejected: not Stainless output |
| Hexlet (three configs) | The organisation has Ruby SDKs only (`amocrm-ruby`, `docker-ruby`, `yoomoney-ruby`), no Python, Go or TS | Rejected: no SDK in a phase 2 language |
| tambo (Python, Go) | No Python or Go SDK repository found in the organisation | Rejected |
| OneBusAway python-sdk, go-sdk | 19 pre-migration commits each carry hashes (`c28ddf5b...`, `ff7ff57d...`), but `OneBusAway/sdk-config` begins 2026-08-11 with two config revisions (`86da42c8`, `c42d3d0a`), none of which match | Stay tier C |
| kernel/hypeman-python, hypeman-ts after 2026-04-17 | No hash keys (v1 §2 for Python) | Rejected |
| scale-agentex-python | `config_hash 593e89b2...` at its last hashed commit matches neither of the 2 revisions of the config path | Rejected |
| sdk-python-apollo | Four hashed commits; the three config revisions match none | Rejected, as v1 (negative adoption test only) |
| open-mrp openmrp-go | Spec not public (v1 §4) | Rejected: spec unverified |
| opencode-sdk-go (MIT) | `config_hash 026ef000...` equals `anomalyco/opencode` `packages/sdk/stainless/stainless.yml@f993541e` for 13 commits. The spec is produced by running the server (`generate.ts`) and was not committed in that period (first spec commit 2025-12) | Config verified, spec not: does not qualify |
| honcho-python-core (Python, Apache-2.0), `9be4f056dd866fde6102220904de433b65211370` | Both hashes verified, config and spec at one `plastic-labs/honcho-stainless-config` commit `d0fe5dad` (`config_hash 33cde6f3...`, `openapi_spec_hash 905416e1...`) | Would qualify; **config repository declares no licence**, so no config fixture is committed |
| lumaai-python (Python, Apache-2.0), `6360134afa6bd6b2255006eada63cec14a31c83f` | Both hashes verified: config `lumalabs/lumaai-api@5b1e6b17` (`8017bd14...`), spec `@5834633b` (`0d7c51a7...`); a second hashed commit `575ffcfc` also pairs | Would qualify; **config repository declares no licence** |
| chamelaion-go, terminal-sdk-go, terminal-sdk-python | `chamelaion-go`: 12 distinct `config_hash` values, config history begins 2026-10, none match. `terminal-sdk-go` and `terminal-sdk-python`: the only config is `fwang/terminal` (one revision from 2024, no licence) | Rejected |

### 4. Are the `generated` and `next` branches public at the pin?

For each adoption fixture: whether both branches exist, how many commits each has within three days of the pin, and
whether a commit on `next` or `generated` has the pin's tree. The branch lineages are separate: `generated` shares
no recent history with `main`, so only tree equality and date proximity are evidence.

| Fixture | `generated` | `next` | Result |
|---|---|---|---|
| isaacus-python `12b6674c` | 46 commits within 3 days; no commit with the pin's tree | pin is itself a `next` commit | **Public pair** |
| isaacus-typescript `3c85fd30` | 49; none with the pin's tree | pin is a `next` commit | **Public pair** |
| hypeman-go `8dd4897f` | 3; none | pin is a `next` commit | **Public pair** |
| hypeman-ts `22f83f9d` | 3; none | pin is a `next` commit | **Public pair** |
| grid-js-sdk `f876a478` | 21; `ee95a3d3` has the pin's tree (one second before) | pin is a `next` commit | **Public pair**, and a generated commit equals the pin tree |
| knock-go `4b86a0d6` | 5 within 3 days; no common ancestor with the pin | pin is a `next` commit | Public pair, but `generated` is unrelated history |
| OneBusAway python-sdk `b90fe1f1` | branch exists, 0 commits within 3 days | exists, 0 within 3 days | **Not public at the pin**: layout constructed (ON-13 item 3) |
| OneBusAway go-sdk `f279718b` | exists, 0 within 3 days | 9 within 3 days; none with the pin's tree; pin is 3 commits ahead of `next` | **Not public at the pin**: layout constructed |
| lumaai-python `6360134a` (added 2026-12-06) | public, head `0fbb20a3` | public, head `23f1a89b` | **Public pair**; whether the pin lies on either branch is UNCONFIRMED: layout constructed (ON-13 item 3) |

The Anthropic parity fixtures were not checked: they are not adoption fixtures.

*Note (2026-12-06, task py-adopt fix round 1).* The lumaai row comes from one read-only `git ls-remote` of
`lumalabs/lumaai-python`, approved by the user and run by the controller (retrieved 2026-12-06T01:52:36Z). It lists the
branches `generated` (`0fbb20a3`), `next` (`23f1a89b`), `main` (`a58d384e`, also tag `v1.21.0`) and
`release-please--branches--main--changes--next` (`937bd8eb`), and the tag `v1.18.2` at `899e6f9c`. The pin `6360134a`
is no branch head. Whether it is an ancestor of `next` or `generated`, and how it relates to `v1.18.2`, was not checked,
because that needs a fetch, which was not approved. Unlike the rows above, no commit counts within three days were read.

### 5. The real `kernel/hypeman` revisions after `ebac6953`

`test/reference/hypeman-go/regenerations.json` lists **22 revisions**, oldest first (task 641 replays the first ten as
real). It is every `kernel/hypeman` commit after `ebac6953` (2026-07-28T19:43:32Z) that changed `stainless.yaml` or
`openapi.yaml`, with the MD5 and SHA-256 of both files at that commit (`IReferenceRegeneration`). The first ten:

| # | Commit | Committed | Config | Spec |
|---|---|---|---|---|
| 1 | `3d55a71b` | 2026-07-29 | same as `ebac6953` | changed |
| 2 | `af39e062` | 2026-08-05 | changed | changed |
| 3 | `c0236222` | 2026-08-05 | same | changed |
| 4 | `5668edbc` | 2026-08-05 | changed | changed |
| 5 | `07d2c6aa` | 2026-08-06 | changed | same |
| 6 | `6f580018` | 2026-08-10 | same | changed |
| 7 | `b7c500bc` | 2026-08-10 | same | changed |
| 8 | `784e4129` | 2026-08-11 | changed | changed |
| 9 | `a93bcbca` | 2026-08-13 | same | changed |
| 10 | `de955268` | 2026-08-17 | changed | same |

Revisions 11 to 22 run to 2026-10-21. The last config change is `f39c2325` (2026-09-01, MD5 `659c3687...`, the
config already pinned as `kernel-hypeman`). The listed revisions carry no SDK-side hash check: hypeman-go's
`.stats.yml` after v0.21.0 was not read, so a regeneration is real input, not a proven SDK match.

### 6. The stlc snapshot

OneBusAway/sdk-config keeps `stainless/custom-code/<lang>/<timestamp>-custom-code.json` for `go`, `java`, `kotlin`,
`node`, `python` and `ruby`: one 196-byte file per language, whose name never changes.

- **What it holds** is four keys and no code: `base` (a commit SHA), `integrated` (a commit SHA), `filename` (its own
  name) and `branch` (`main`). The go file at `5ff50227` (2026-08-24) is `base f12ab52b...`,
  `integrated f279718b...`, and `integrated` equals the pinned OneBusAway go-sdk commit. At `c1c9930b`
  (2026-08-23 07:13, two minutes after the SDK's `aef4cc0d`) `integrated` was `aef4cc0d`, the go-sdk's own commit.
  `integrated` therefore tracks the public `main` tip, and every seal commit moves it.
- **`base` is not in the public SDK repository.** `f12ab52b`, `1de9d97a`, `766075b5` and similar resolve to no commit
  in `OneBusAway/go-sdk`, so they name a private commit (the upstream generated build).
- **What it settles:** it ties an SDK commit to a config revision by SHA rather than by date, which tightens the
  OneBusAway pairing (the config at `c42d3d0a` was current at both seals). It does not carry hashes, so the pairing
  stays tier C, and it does not say where the custom-code delta itself is stored.
- **Owner.** The snapshot does not settle the meaning of the custom-code tracking for the 1021 M3 rows: the delta is
  not in the file and `base` is private. The owner stays **phase 3, re-check on new evidence**.

### 7. What is still UNCONFIRMED

- v1 §4 stands, except that the knock spec is now also unreproduced for knock-node (six hashes against 93 docs
  revisions) and the isaacus, hypeman and grid specs are verified on the TypeScript side.
- Whether the hypeman-go commits after v0.21.0 record hashes: not read.
- Whether honcho-stainless-config and lumaai-api carry an unstated licence beyond the missing `LICENSE` file: the
  GitHub licence API returns nothing for either.
- Python and Go candidates beyond the public configs GitHub code search returned (about 90 repositories): a private
  or differently named config would not appear.

### 8. Append 2026-11-10: fetch-only config pins (task 600b, ON-26)

Python now has **3 tier-A fixtures** (isaacus-python, honcho-python-core, lumaai-python). Go stays at **1** (the ON-12
shortfall stands); TypeScript stays at 3.

**The mechanism.** `reference.json` may carry a `config` record (`IReferenceConfigPin`): the raw URL at a config-repo
commit, that commit, the SHA-256, the MD5 (the SDK's `config_hash`) and a cache file name. `pnpm reference:fetch`
downloads it through the same `fetchPinnedFile` as the spec, refuses a SHA-256 or MD5 mismatch, and writes only into
the git-ignored `test/reference/.cache/`. The two fixtures commit no config or spec byte, only the record and the SDK
file hashes. This is how a licence-undeclared config serves as a reference without being redistributed.

| Fixture | SDK commit | Config repository pin | Config MD5 = `config_hash` | Spec MD5 = `openapi_spec_hash` | SDK licence |
|---|---|---|---|---|---|
| `honcho-python-core-9be4f056` | `9be4f056dd866fde6102220904de433b65211370` | `plastic-labs/honcho-stainless-config@d0fe5dad` | `33cde6f3...` | `905416e1...` | Apache-2.0 |
| `lumaai-python-6360134a` | `6360134afa6bd6b2255006eada63cec14a31c83f` | `lumalabs/lumaai-api@5834633b` | `8017bd14...` | `0d7c51a7...` | Apache-2.0 |

Both hashes were computed here from the fetched bytes and equal the values in the cached SDK `.stats.yml`. The honcho
spec's SHA-256 also equals the hash in the `openapi_spec_url` file name. The `storage.googleapis.com` spec URLs in the
`.stats.yml` files now answer 404, so the specs are pinned at the config-repository commit instead. For lumaai the
config bytes are identical at `5b1e6b17` (task 600's pairing) and `5834633b`; the pin uses `5834633b`, where config and
spec are at one commit. The SDK repositories are Apache-2.0 (GitHub licence API), which permits pinning their files
(hashes of them) and reading them as data; the config repositories stay licence-undeclared, which is why their bytes
are fetch-only. The unconfirmed item in §7 about an unstated licence is unchanged.

### 9. Append 2026-12-06: lumaai-python as an adoption fixture (M7, task py-adopt)

**The inputs are the pinned SDK commit's.** All read from the pinned caches, no network beyond `pnpm reference:fetch`:

| Evidence | Value | Equals |
|---|---|---|
| MD5 of the pinned spec `lumaai-api@5834633b` `openapi.yaml` | `0d7c51a7879bd64af744873592265d4b` | `openapi_spec_hash` in `.stats.yml@6360134a` |
| MD5 of the pinned config `lumaai-api@5834633b` `openapi.stainless.yml` | `8017bd140eecc6eedb1d788d7b0edb3b` | `config_hash` in `.stats.yml@6360134a` |
| SHA-256 of the pinned spec | `d1f79351570e22aabbc239b2ae4a855aef2695fdeae5c07275219399d28e446f` | the hash in `.stats.yml@6360134a`'s `openapi_spec_url` file name |
| stainlex's own build of the two (`StatsFileService`) | `.stats.yml` with `configured_endpoints: 13`, the same two hashes | `.stats.yml@6360134a` line for line |
| `stainlex adopt` of the pinned tree with the pinned config's own bytes, rungs 1 to 3 | rung 2 `pinned` (both MD5s equal, and the `openapi_spec_url` SHA-256 matches), rung 3 `passed` (13 endpoints) | — |

The matrix row is set `adopt: true`, on the hash pairing above and the public pair of §4 (the lumaai row, filled by
fix round 1). Whether the pin lies on `generated` or `next` is UNCONFIRMED, so the adoption layout is constructed
(ON-13 item 3).

**Release files re-pinned at the same commit.** `reference.json` now includes `.release-please-manifest.json` (root
package `1.18.2`), `release-please-config.json` (`release-type: python`, `extra-files: ["src/lumaai/_version.py"]`)
and `CHANGELOG.md` (newest entry `1.18.2 (2025-12-19)`). The re-pin listed the commit's tree afresh: the 90 earlier
SHA-256s did not move, and 3 files were added (93 in all).

<!-- source: 03-stainless-reference/release-please-implicit-version-files-v1.md -->

## release-please implicit version files (task 597-Q, 2026-12-05)

Sibling of [release workflow observed](release-workflow-observed-v1.md), §9 (note).

`strategies/python.ts`, `strategies/node.ts` and the updaters they call are now pinned at `ea20bc26` (the
`release-please-ea20bc26` fixture's include list, fetched with `pnpm reference:fetch`; no earlier pin moved).
Citations are `src/<file>:<line>@ea20bc26`.

| `release-type` | Files bumped without an `extra-files` entry | Source |
|---|---|---|
| `node` | `package-lock.json` and `npm-shrinkwrap.json`: top-level `version`, plus `packages[""].version` when `lockfileVersion` is 2 or 3 | `strategies/node.ts:36-46`; `updaters/node/package-lock-json.ts:39-50` |
| `node` | `samples/package.json`: `dependencies[<name in package.json>]` becomes `^<version>`, only when it is present | `strategies/node.ts:48-55`; `updaters/node/samples-package-json.ts:44-55` |
| `node` | `package.json`: `version` set to the new version | `strategies/node.ts:67-74`; `updaters/node/package-json.ts:51-54` |
| `python` | `setup.cfg`: first `version = X.Y.Z[-word]` | `strategies/python.ts:68-74`; `updaters/python/setup-cfg.ts:27-30` |
| `python` | `setup.py`: first quoted `version = "X.Y.Z[-word]"` | `strategies/python.ts:76-82`; `updaters/python/setup-py.ts:27-30` |
| `python` | `pyproject.toml`: `version` of the `[project]` table, else `[tool.poetry]`; a `dynamic` version is skipped with a warning | `strategies/python.ts:84-104`; `updaters/python/pyproject-toml.ts:51-73` |
| `python` | `<name>/__init__.py` and `src/<name>/__init__.py` for the project name and its `-` to `_` spelling: `__version__ = "X.Y.Z[-word]"` | `strategies/python.ts:106-121`; `updaters/python/python-file-with-version.ts:26-31` |
| `python` | every `version.py` found in the repository, same pattern | `strategies/python.ts:123-138` |

Not settled by the pin, so not written: `replaceTomlValue` (`util/toml-edit`, how the TOML edit keeps its layout),
`ChangelogJson` (the machine-readable `changelog.json`, `python.ts:140-154`, `node.ts:76-89`), the Python
`component` that names the project when `pyproject.toml` has none (`python.ts:88`), and the `go` strategy.
Version dependency updates in `package.json` and the lock files read a `versionsMap`, which is empty for one
package (`strategies/base.ts:576-580`). Every cached Python SDK carries the released version in `pyproject.toml` (the F38 page's 597-P note), which the `python` strategy's unconditional `pyproject.toml` update explains.

<!-- source: 03-stainless-reference/release-workflow-observed-v1.md -->

## Release and publish workflows observed in public Stainless SDKs (v1)

Stainlex is an open-source SDK generator with the full functionality of Stainless. A Stainless-generated repository
carries release-please state, a release-doctor job, publish scripts and, in some repos, a release-creating
workflow. This page records what those files say in eight public SDKs, so the release and publish work of M6b
([F38](../02-spec/f38-versioning-and-release.md), [F39](../02-spec/f39-publishing.md),
[repo adoption](../04-migration/repo-adoption.md) section 5) is written against evidence. Everything is
paraphrased. Short identifiers (file names, keys, step names, commands) are quoted as they appear. Nothing read
was executed.

Read under decision D97 (pinned, read-only `gh api` reads by commit SHA) on 2026-11-11. This is task 551 of the
[M6 repo plan](../07-implementation/phase-2/m6-repo-plan-v1.md). The page is versioned (`-v1`); a later recon adds
a `-v2`, never an overwrite.

**Citation form.** `repo path:line@sha7`: the repository short name, the path, the line, and the first seven
characters of the commit read. History and API claims name the commit or pull request instead of a line.

| Short name | Repository and tag | Commit read | Cached fixture |
|---|---|---|---|
| `an-py` | anthropic-sdk-python `v0.90.0` | `40155da` | `anthropic-sdk-python-0.90.0` |
| `an-ts` | anthropic-sdk-typescript `sdk-v0.85.0` | `4368602` | none (see section 9) |
| `an-go` | anthropic-sdk-go `v1.31.0` | `80df704` | `anthropic-sdk-go-1.31.0` |
| `is-py` | isaacus-python, between tags (manifest `0.16.0`) | `12b6674` | `isaacus-python-12b6674c` |
| `is-ts` | isaacus-typescript, manifest `0.17.0` | `3c85fd3` | `isaacus-typescript-3c85fd30` |
| `kn-go` | knock-go `v1.5.0` | `4b86a0d` | `knock-go-1.5.0` |
| `hy-go` | hypeman-go `v0.21.0` | `8dd4897` | `hypeman-go-0.21.0` |
| `hy-ts` | hypeman-ts, manifest `0.2.2` | `22f83f9` | `hypeman-ts-22f83f9d` |

The task named five SDKs (an-ts, an-py, isaacus, an-go, knock-go). `is-ts`, `hy-ts` and `hy-go` are added because
they are already in the reference manifest and they fill gaps the five leave: a single-package TypeScript release,
the OIDC npm publish, and a second Go config.

The release files of seven fixtures are now pinned: each fixture's `reference.json` `include` list gained the
release workflows, `bin/` scripts, `.release-please-manifest.json`, `release-please-config.json` and `CHANGELOG.md`,
with their SHA-256 in `files`. `pnpm reference:fetch <fixture>` stores them in the git-ignored cache, so oracle inputs
are read from the hash-checked cache and never copied into the repo.

### 1. Provenance of each file

The rule is Appendix A of the [phase 2 plan](../07-implementation/phase-2-plan-v1.md). Workflow, shell and JSON files
carry no generated-file banner, so provenance rests on history: the commits touching each path up to the pin, read
with the commits API. A commit author alone is weak, because Stainless re-commits human patches as the bot, and a
release squash (`release: X (#N)`, committer GitHub) can carry unrelated lines. Castiron never counts, and none of
these releases is from after a generator switch.

| File | Pin | History up to the pin | Verdict |
|---|---|---|---|
| `an-py bin/check-release-environment`, `bin/publish-pypi`, `release-please-config.json` | `40155da` | Bot-authored only (for example `2970763`, `df679ca`, `8c4527b`). | Stainless evidence |
| `an-py .github/workflows/create-releases.yml`, `release-doctor.yml` | `40155da` | Added and reshaped by bot commits `d0ea8cb`, `70f9dd9`, `b1b347c`, `7f623eb`, `02c3030`. Re-added by `40b39a9` (author a person, committer the bot app, "add back release workflow"). | Stainless evidence; the `40b39a9` re-add is a caveat |
| `an-py .github/workflows/publish-pypi.yml` | `40155da` | As above, plus human PR `e8bd777` (RobertCraigie, #710) which added the `environment` line (`:11`). The same line is bot-origin in the other two workflows (`b1b347c`). | Stainless evidence, except `:11`: UNCONFIRMED |
| checkout line `@v6` in every `an-py` and `an-ts` workflow | `40155da`, `4368602` | Arrived in release squashes `9c485f6` and `7b4849b`. | UNCONFIRMED |
| `is-ts .github/workflows/publish-npm.yml`, `scripts/publish-packages.ts`, `release-please-config.json` | `3c85fd3` | Bot-authored only: `130248c` to `2d6f927` (workflow), `efe94d9` (script, "added npm MCP server"; also the multi-entry `extra-files`), `71f6b36` (config). | Stainless evidence: the `path` input, the `paths_released` flow and the object-form `extra-files` entry are the same kinds of shape the `an-ts` rows below carry |
| `an-ts bin/check-release-environment`, `bin/publish-npm` | `4368602` | Bot-authored only (`5fa2ebf`, `5c1689e`, origin `1d5f87d`). | Stainless evidence |
| `an-ts .github/workflows/create-releases.yml`, `publish-npm.yml`, `scripts/publish-packages.ts`, `bin/replace-internal-symlinks`, `release-please-config.json` | `4368602` | Many human-authored commits (RobertCraigie, dtmeadows, meorphis: for example `23431f1`, `c25200c`, `f09faae`). The switch from `bin/publish-npm` to `scripts/publish-packages.ts` arrived in the release squash `7b4849b`. | The an-ts specifics (five-package map, component tags, `DATA`, `replace-internal-symlinks`, the `chore: release main` title) are UNCONFIRMED (section 8). The `scripts/publish-packages.ts` flow and the `path` input are the same kind of shape as `is-ts`, whose copies are bot-only (next row): evidence through `is-ts`, not `an-ts`. The bot origin, `bin/publish-npm`, is the single-package evidence |
| `an-go .github/workflows/create-releases.yml`, `release-please-config.json` | `80df704` | Five and three commits, all bot (`5ff0ff8`, `8473bdd`, `c93b7cd`). | Stainless evidence |
| `kn-go`, `hy-go` `release-please-config.json` | `4b86a0d`, `8dd4897` | One commit each: `7ba2603` (bot, the squash of release PR #44) and `66c7ac5` (bot, "update SDK settings"). | Stainless evidence; `kn-go` carries the squash caveat |
| `is-py` and `is-ts` workflows, `bin/` scripts, config | `12b6674`, `3c85fd3` | Bot-authored only (`eb4057b`, `3cb8672`, `ff4ced3`, `2d6f927`, `02f5170`, `3f2772e`, `efe94d9`). | Stainless evidence |
| `hy-ts` workflows, `bin/` scripts, config | `22f83f9` | Bot-authored only, newest `31bca82` ("Use OIDC for Stainless npm publishing", 2026-03-28). | Stainless evidence |
| `.release-please-manifest.json` and `CHANGELOG.md`, all | each pin | Written by the release pull requests, bot-authored (for example `an-py` `40155da`, "release: 0.90.0"). | Stainless evidence |
| Release PR title, header, branch, labels, GitHub release author and flags | the release commit | Read from the GitHub API for the pull request that produced each release commit (`/commits/<sha>/pulls`). They are API data, not files, so they carry no line number. | Stainless evidence (author `stainless-app[bot]`) |


**Caveat (controller, 2026-11-11).** "Bot-only" for an `is-ts` file means its commit authors at the pinned commit are the Stainless bot. Author history is a weak signal for TypeScript files under the provenance rule (phase-2 plan, Appendix A), and it cannot be re-checked offline, so these rows are evidence with that caveat, not proof.

### 2. The release-please state

Every repo has a manifest and a config at the root.

**Manifest.** A JSON object mapping a package path to its current version. A single-package repo has one entry,
`".": "<version>"` (`an-py .release-please-manifest.json:2@40155da` = `0.90.0`; `an-go` `1.31.0`; `kn-go` `1.5.0`;
`hy-go` `0.21.0`; `is-py` `0.16.0`; `is-ts` `0.17.0`; `hy-ts` `0.2.2`). The files have no trailing newline in
most repos. `an-ts` is multi-package (section 8).

**Config, field by field.** The eight configs differ only in the rows marked "varies". Every `an-ts` cite below was read through `gh api` and is not hash-checked (section 9). Line numbers are those of
`an-py` and equal `an-go`, `kn-go`, `hy-go`, `is-py`, `is-ts` and `hy-ts` for lines 5 to 13 (checked with a diff);
`an-ts` is the same shifted by four (`:9-17`).

| Field | Observed value | Where | Repo adoption §5 group |
|---|---|---|---|
| `packages` | `{ ".": {} }`, one root package | `an-py release-please-config.json:2-4@40155da` | not listed in §5 (structure) |
| `$schema` | A URL in the `stainless-api/release-please` fork's `schemas/config.json`, `main` branch. Identical in all eight. Not fetched | `an-py ...:5@40155da` | not listed in §5 |
| `include-v-in-tag` | `true` | `an-py ...:6@40155da` | tag shape |
| `include-component-in-tag` | `false`; `true` only in `an-ts` | `an-py ...:7@40155da`, `an-ts ...:11@4368602, not hash-checked` | tag shape |
| `versioning` | `"prerelease"` | `an-py ...:8@40155da` | prerelease versioning |
| `prerelease` | `true` | `an-py ...:9@40155da` | prerelease versioning |
| `bump-minor-pre-major` | `true` | `an-py ...:10@40155da` | pre-1.0 bump rules |
| `bump-patch-for-minor-pre-major` | `false` | `an-py ...:11@40155da` | pre-1.0 bump rules |
| `pull-request-header` | `"Automated Release PR"` | `an-py ...:12@40155da` | PR presentation |
| `pull-request-title-pattern` | `"release: ${version}"` | `an-py ...:13@40155da` | PR presentation |
| `changelog-sections` | Eleven `{type, section}` entries, in this order: `feat` Features, `fix` Bug Fixes, `perf` Performance Improvements, `revert` Reverts, `chore` Chores, `docs` Documentation, `style` Styles, `refactor` Refactors, `test` Tests, `build` Build System, `ci` Continuous Integration. Only `test` and `ci` carry `"hidden": true`. Identical in all eight | `an-py ...:14-61@40155da`, hidden at `:50` and `:59` | changelog sections |
| `release-type` | varies: `python` (`an-py`, `is-py`), `node` (`an-ts`, `is-ts`, `hy-ts`), `go` (`an-go`, `kn-go`, `hy-go`) | `an-py ...:62@40155da`, `an-go ...:62@80df704`, `an-ts ...:66@4368602, not hash-checked` | not listed in §5 |
| `extra-files` | varies, see below | `an-py ...:63-65@40155da` | `extra-files` |

`extra-files` per repo (the files whose embedded version release-please rewrites):

| Repo | Entries | Cite |
|---|---|---|
| `an-py` | `src/anthropic/_version.py` | `an-py ...:63-65@40155da` |
| `is-py` | `src/isaacus/_version.py` | `is-py release-please-config.json:63-65@12b6674` |
| `an-go` | `internal/version.go`, `README.md`, `.github/workflows/create-releases.yml` | `an-go ...:63-67@80df704` |
| `kn-go`, `hy-go` | `internal/version.go`, `README.md` | `kn-go ...:63-66@4b86a0d` |
| `hy-ts` | `src/version.ts`, `README.md` (one line) | `hy-ts ...:63@22f83f9` |
| `is-ts` | `src/version.ts`, `README.md`, `packages/mcp-server/yarn.lock`, and an object `{type: "json", path: "packages/mcp-server/package.json", jsonpath: "$.version"}` | `is-ts ...:63-72@3c85fd3`, the object form at `:67-71` |
| `an-ts` | `src/version.ts`, `README.md` and four `packages/*/yarn.lock` | `an-ts ...:67-74@4368602, not hash-checked` |

Two things stand out. The Go repos list a workflow file as an extra file in one repo only (`an-go`), because that
file holds a version string inside a `x-release-please-start-version` block (`an-go
.github/workflows/create-releases.yml:28-31@80df704`). And the object form of an `extra-files` entry exists
(`is-ts`), so a reader of this field must accept both a string and an object with `type`, `path` and `jsonpath`.
`type: "json"` is the only object type seen.

**History of three fields.** All from bot commits before the pin, so they show the field was once set differently.
`bump-patch-for-minor-pre-major` was `true` until a later change (`an-py` `1681862` shows it `true`, 2023-09-15; it is
`false` at the pin). `pull-request-title-pattern` was added by `1681862`. `versioning: "prerelease"` and `prerelease`
came with `9723a89` ("support pre-release versioning", 2024-01-30). A `reviewers` key (a list of GitHub handles) was
added by `029a9e1` (2023-08-14) and removed by `8c4527b` (2024-08-15), which replaced it with a `.github/CODEOWNERS`
file (`* @anthropics/sdk`, read through `gh api` at `an-py` `40155da`, line 4, not hash-checked, since `.github/CODEOWNERS` is not in the include list; the same file exists in `an-go` and `an-ts`). So at
the pins, review assignment is by CODEOWNERS and the config has no reviewers field. That bears on
`codeflow.reviewers` (F38) and `code_owners` (F34); the mapping from the `stainless.yml` key to either file is
UNCONFIRMED, because no public `stainless.yml` for these SDKs exists.

### 3. The release pull request

Read from the pull request behind each release commit (API data, section 1).

| Item | Observed | Cite |
|---|---|---|
| Head branch | `release-please--branches--main--changes--next`, in all seven single-package repos | PRs `an-py` #1344, `an-go` #310, `is-py` #74, `kn-go` #49, `hy-go` #40, `an-ts` #978 |
| Base branch | `main` | same pull requests |
| Author | `stainless-app[bot]` | same |
| Title | `release: <version>` (for example `release: 0.90.0`), matching `pull-request-title-pattern`. `an-ts` is the exception: `chore: release main` | `an-py` #1344, `an-ts` #978 |
| Body | Starts with the header text, then `---`, then the changelog section for the version (`## 0.90.0 (2026-04-07)`, a `Full Changelog` compare link, then `###` groups). It ends with a rule and a footer: managed by Stainless's GitHub App; the version follows the commit messages; an owner can instead set a version by editing the title; rebase-merge or squash-merge is recommended; links to Stainless's site and docs. The footer's wording and URLs are Stainless's and are not reproduced here | `an-py` #1344 |
| Label after merge | `autorelease: tagged` | all seven |
| Merge | One merge commit per release PR. Squash: subject `release: <version>` (or `release: <version> (#N)`), `an-py` `40155da`, `an-go` `80df704`, `kn-go` `4b86a0d`. Merge commit: subject `Merge pull request #N from <owner>/release-please--branches--main--changes--next`, `is-py` `948c291`, `hy-go` `8dd4897`. Both occur, so stainlex cannot assume either | commits above |

The head-branch name has the base branch (`main`) and the source branch (`next`, which F38's design already uses)
in it. Only one base was seen; the pattern for another base is UNCONFIRMED. `release-doctor.yml` tests for a head
branch starting with `release-please` or equal to `next` (section 5), which agrees with the name.

Whether the label before merge is something other than `autorelease: tagged` is UNCONFIRMED: only closed PRs were read.

**Multi-package title (`an-ts`).** At `an-ts` PR #978 the title is `chore: release main` although the config sets
`release: ${version}` (`an-ts release-please-config.json:17@4368602, not hash-checked`), and the body wraps each package in a
`<details>` block headed `<package>: <version>`, opened with a sparkles line in place of the plain header. The file
history is human-touched (section 1), so this is the multi-package shape and is UNCONFIRMED as Stainless behaviour.

### 4. Tags, GitHub releases and the changelog

**Tags.** `v<version>` with the `v` (`v0.90.0`, `v1.31.0`, `v1.5.0`), matching `include-v-in-tag: true`. Versions
of the form `0.1.0-alpha.1` exist as tags: `v0.1.0-alpha.1` in `an-go` and `is-py` (tag list read through the API).
`an-ts` tags carry a component prefix, `sdk-v0.85.0`, with sibling components `vertex-sdk-`, `bedrock-sdk-`,
`foundry-sdk-`, `aws-sdk-` and `google-cloud-sdk-`, and 43 older tags with no prefix (`v0.x`). That matches
`include-component-in-tag: true`; how the name `sdk` is derived is UNCONFIRMED. The tags `an-py` `v0.90.0`, `an-ts`
`sdk-v0.85.0` and `an-go` `v1.31.0` all point at the release commit read (API: `git/ref/tags`, `object.sha`).

**GitHub releases.** One per tag, authored by `stainless-app[bot]`, targeting the release commit, with the changelog
section as its body. The name is the tag (`v0.90.0`), or `sdk: v0.85.0` for the `an-ts` component. The pre-release
flag is `true` on `-alpha.N` versions (`an-go` `v0.2.0-alpha.1`, `is-py` `v0.1.0-alpha.1`) and `false` on stable
and `0.x` releases (`an-py` `v0.90.0`, `kn-go` `v1.5.0`). What sets the flag is UNCONFIRMED; it is not the config's
`prerelease: true`, which is on in every repo including those with a `false` release.

**Release creator and the CI-identity question.** All releases and tags were authored by the hosted app, and the
repos hold no token for creating them: `an-py create-releases.yml` passes a `STAINLESS_API_KEY` secret to a
Stainless-owned action (section 5), and `kn-go`, `hy-go`, `is-py`, `is-ts` and `hy-ts` have no release-creating
workflow at all yet have bot-authored tags and releases. How the app creates them is UNCONFIRMED. Nothing here
shows the `GITHUB_TOKEN` problem F38 describes (that evidence is the customer pipeline in raw 06 section 20).

**Changelog.** `CHANGELOG.md` starts `# Changelog`, then one block per release, newest first
(`an-py CHANGELOG.md:1-14@40155da`; the other repos start the same way):

- a level-2 heading `## <version> (<YYYY-MM-DD>)`;
- a line `Full Changelog:` followed by a markdown link whose text is `v<prev>...v<this>` and whose target is the repo's `/compare/v<prev>...v<this>` URL (with the component prefix in
  `an-ts`: `sdk-v0.84.0...sdk-v0.85.0`);
- level-3 groups named by `changelog-sections` (Features, Bug Fixes, and so on), in config order, each a bulleted
  list;
- an entry is `* **<scope>:** <text> (` plus a link with the 7-character SHA as text and the repo's `/commit/<full sha>` URL as target `)`, with a pull-request link such as `#810`
  before the commit link when the commit carries one (`an-ts CHANGELOG.md:9@4368602, not hash-checked`);
- two blank lines between groups in the same release, one blank line between releases.

The `test` and `ci` types are hidden, as the config says; no `Tests` or `Continuous Integration` group occurs in the
heads read (each fixture's first 60 lines). Entry text of generated changes is the commit subject, for example `api update` in `kn-go` (`4b86a0d`).

### 5. The workflows

Five file names appear. Which repos have which:

| Workflow | an-py | an-ts | an-go | is-py | is-ts | kn-go | hy-go | hy-ts |
|---|---|---|---|---|---|---|---|---|
| `create-releases.yml` | yes | yes | yes | no | no | no | no | no |
| `publish-pypi.yml` | yes | - | - | yes | - | - | - | - |
| `publish-npm.yml` | - | yes | - | - | yes | - | - | yes |
| `release-doctor.yml` | yes | yes | no | yes | yes | no | no | yes |

Go has no publish workflow and no doctor in any of the three repos (the tag is the publication, as F39 says).
Only the three Anthropic repos have `create-releases.yml`.

#### 5.1 `create-releases.yml` (an-py, an-ts, an-go)

Workflow name `Create releases` (`an-py ...:1@40155da`).

- **Triggers.** A push to `main` and a daily schedule at 05:00 UTC (`:2-7`). No manual trigger. The cron was added by
  bot commit `7f623eb` (2023-12-17, "run release workflow once per day").
- **Job.** `release`, `ubuntu-latest`, gated on the ref `refs/heads/main` and a repository-name check so forks do not
  run it (`:12`), with `environment: production-release` (`:14`).
- **Steps.** (1) checkout (`:17`). (2) A Stainless-owned action, `stainless-api/trigger-release-please@v1`, id
  `release`, given the repo's full name and the `STAINLESS_API_KEY` secret (`:19-23`). It creates or updates the release
  PR and, on a merge, the tag and release; the workflow reads its output `releases_created` as a gate. (3) Language
  setup and a publish step, each guarded by that output (`:25-36`).
- **Publish step per language.** Python: install `uv` (version `0.9.13`), then `bash ./bin/publish-pypi` with
  `PYPI_TOKEN` from `ANTHROPIC_PYPI_TOKEN`, else `PYPI_TOKEN` (`an-py ...:25-36@40155da`). TypeScript: set up Node 20,
  `yarn install`, replace internal symlinks, then `yarn tsn scripts/publish-packages.ts` with `NPM_TOKEN`. The script call is the shape `is-ts` has in its own publish workflow (`is-ts publish-npm.yml:34-43@3c85fd3`, bot-only); passing the action's whole output as `DATA` is `an-ts` only (`an-ts ...:42-45@4368602, not hash-checked`: UNCONFIRMED, section 8). Go: no publish, only a call to
  the Go package index to fetch the new tag, with the version read from the manifest inside an
  `x-release-please-start-version` block (`an-go ...:25-31@80df704`).
- **What the action does inside.** UNCONFIRMED. Its `action.yml` was not read (outside the pinned reads). What the
  workflow shows: it needs a Stainless API key, so it is a hosted piece (P8).

#### 5.2 `publish-pypi.yml` and `publish-npm.yml`

The two shapes in the file headers:

- **Manual only.** `an-py`, `an-ts`: trigger is `workflow_dispatch` alone, with a comment saying the workflow exists
  to re-run a failed publish (`an-py publish-pypi.yml:1-5@40155da`). The `an-ts` and `is-ts` ones take a `path` input
  (`is-ts publish-npm.yml:6-10@3c85fd3`, bot-only, so evidence; `an-ts publish-npm.yml:5-9@4368602, not hash-checked`, same shape).
- **Release-triggered and manual.** `is-py`, `is-ts`, `hy-ts`: triggers are `workflow_dispatch` and `release` with
  type `published` (`is-py publish-pypi.yml:5-9@12b6674`, `hy-ts publish-npm.yml:5-9@22f83f9`). The comment says it
  runs when a release is created and can be re-run by hand. This is the shape F39's "runs when a release is
  published and can be run by hand" describes.

Common job: name `publish`, `ubuntu-latest`. Steps: checkout, language setup, a dependency install for npm, then one
publish step. Environment `production-release` only in `an-py` and `an-ts` (`:11`, `:15`).

| Repo | Setup | Publish step | Secret | Cite |
|---|---|---|---|---|
| `an-py` | `uv` 0.9.13 | `bash ./bin/publish-pypi` | `PYPI_TOKEN` from `ANTHROPIC_PYPI_TOKEN`, else `PYPI_TOKEN` | `an-py publish-pypi.yml:16-25@40155da` |
| `is-py` | Rye 0.44.0, installed by `curl` of the Rye site (`is-py:19-25`) | `bash ./bin/publish-pypi` | `PYPI_TOKEN` from `ISAACUS_PYPI_TOKEN`, else `PYPI_TOKEN` | `is-py publish-pypi.yml:19-31@12b6674` |
| `is-ts` | Node 20, `yarn install`; `permissions: contents: write` | `yarn tsn scripts/publish-packages.ts` with a `paths_released` JSON; then `gh release upload` of the MCP server's `.mcpb` bundle | `NPM_TOKEN` from `ISAACUS_NPM_TOKEN`, else `NPM_TOKEN`; `GH_TOKEN` from `GITHUB_TOKEN` | `is-ts publish-npm.yml:19-50@3c85fd3` |
| `hy-ts` | Node 20, `pnpm` via `pnpm/action-setup`, `pnpm install`; `permissions: contents: read, id-token: write` | `bash ./bin/publish-npm` | none | `hy-ts publish-npm.yml:15-36@22f83f9` |

The secret name pattern is `<ORG>_<REGISTRY>_TOKEN || <REGISTRY>_TOKEN`: the organisation-specific secret wins over
a generic one.

#### 5.3 `bin/publish-pypi`

Python, three lines of action: make a `dist` folder, build, publish with the token. Two toolchains:
`uv build` then `uv publish --token=$PYPI_TOKEN`, with `rm -rf dist` first (`an-py bin/publish-pypi:3-7@40155da`);
`rye build --clean` then `rye publish --yes --token=$PYPI_TOKEN` (`is-py bin/publish-pypi:3-6@12b6674`). Strict
mode `set -eux`. The toolchain follows the repo's package manager (`uv` since `df679ca`, 2025-06-02, a refactor from
Rye in `an-py`), consistent with F39's "edition or `use_uv`" note.

#### 5.4 `bin/publish-npm`

Identical in `an-ts` and `is-ts` (diff clean), with a pnpm and OIDC variant in `hy-ts`.

1. Token. Writes the registry auth token from `NPM_TOKEN` (`an-ts bin/publish-npm:5@4368602, not hash-checked`).
2. Build, then work inside `dist` (`:7-8`).
3. Read the package name and version from `dist/package.json` with `jq` (`:11-12`).
4. Ask the registry for the latest version (`npm view`), tolerating an E404 (a package that does not exist yet, so
   no last version) and failing on any other error payload (`:24-38`).
5. **Dist-tag.** The tag is `latest`, unless the version being published is a pre-release (a `-<word>` suffix) and the
   last published version is stable; then the tag is that word (`:41-58`). So `1.2.0-beta.1` over a stable
   `1.1.0` is published as `beta`, and `1.2.0` as `latest`. This is the evidence for F39 acceptance 3. When there is no
   published version the tag is `latest` even for a pre-release (`:49-51,56-58`).
6. `yarn publish --tag "$TAG"` (`:61`).

The `hy-ts` variant (`hy-ts bin/publish-npm:5-10,12,65-69@22f83f9`): the token is optional; with none set and
no `ACTIONS_ID_TOKEN_REQUEST_TOKEN` in the environment (no OIDC permission) the script exits with an error naming
`NPM_TOKEN`. It builds with `pnpm`, installs `npm@11.6.2` into a side folder (`../oidc/`) and runs
`pnpm publish --npm-path <that npm> --no-git-checks --tag "$TAG"`. The version `11.6.2` is the value seen; whether it
is generated from a fixed pin is UNCONFIRMED. Origin: bot commit `31bca82` ("Use OIDC for Stainless npm publishing",
2026-03-28), so OIDC publishing is Stainless evidence for npm and the first such commit is that one.

None of the scripts checks whether the version is already on the registry before publishing; F39's
"idempotent publishing" is not observed (UNCONFIRMED as a Stainless behaviour).

#### 5.5 `release-doctor.yml` and `bin/check-release-environment`

Workflow name `Release Doctor`, job `release_doctor`, `ubuntu-latest`. Two trigger shapes:

- **Push shape** (`an-py`, `an-ts`): `push` to `main` and `workflow_dispatch` (`an-py release-doctor.yml:2-6@40155da`).
  Runs in `environment: production-release` (`:12`).
- **Pull-request shape** (`is-py`, `is-ts`, `hy-ts`): `pull_request` into `main` and `workflow_dispatch`
  (`is-py release-doctor.yml:2-6@12b6674`). No `environment`.

Both carry the same job condition: the repository name, and (a push, a manual run, a head branch starting with
`release-please`, or a head branch named `next`) (`an-py ...:13@40155da`). With the pull-request trigger, only the
last two can be true, so the job runs for the release PR and for a PR from `next`. The two shapes are not
dated by the files; the non-Anthropic repos (`is-py`, `is-ts`, `hy-ts`) use the pull-request shape and the
Anthropic repos the push shape. Whether Stainless switched shapes is UNCONFIRMED.

The single step runs `bash ./bin/check-release-environment`, passing the secrets it checks as environment variables
(`an-py ...:18-23@40155da`). The script collects an error string per unset variable, prints a heading and the list,
and exits 1; with none it prints a ready message (`an-py bin/check-release-environment:3-25@40155da`).

| Repo | Variables checked | Cite |
|---|---|---|
| `an-py` | `STAINLESS_API_KEY`, `PYPI_TOKEN` | `an-py bin/check-release-environment:5-11@40155da` |
| `an-ts` | `STAINLESS_API_KEY`, `NPM_TOKEN` | `an-ts bin/check-release-environment:5-11@4368602, not hash-checked` |
| `is-py` | `PYPI_TOKEN` | `is-py bin/check-release-environment:5-7@12b6674` |
| `is-ts` | `NPM_TOKEN` | `is-ts bin/check-release-environment:5-7@3c85fd3` |
| `hy-ts` | none: the error list is declared empty and never filled (OIDC publish, no token) | `hy-ts bin/check-release-environment:3-5@22f83f9` |

So the one-check-per-token-registry rule that F39 marks UNCONFIRMED is supported by what is seen in `is-py`, `is-ts` and the
Anthropic repos: the doctor checks exactly the variables the publish step uses, plus `STAINLESS_API_KEY` where the
repo calls the hosted release action. Where publishing is by OIDC the script exists and checks nothing, so "no
npm check" (F39 acceptance 1) is the empty list, not a missing file. The message wording differs per repo only in
the variable name and a trailing full stop; a fix commit "report correct token name" (`2970763` in `an-py`,
`3cb8672` in `is-py`, `5fa2ebf`, `02f5170`) shows the name in the message follows the variable. The Stainless-owned
check on `STAINLESS_API_KEY` is hosted (P8).

### 6. Action references

Each `uses:` in the release and publish workflows. All are floating tags in the files. The SHAs are what each tag
resolves to on the retrieval date, 2026-11-11, from `gh api repos/<owner>/<repo>/commits/<ref>`; they are not what the
tag pointed to when the SDK was released, so they identify a version stainlex may pin, not the one Stainless used.

| Action | Tag in the file | Where | Commit on 2026-11-11 | Commit date |
|---|---|---|---|---|
| `actions/checkout` | `v6` | every workflow here | `d23441a48e516b6c34aea4fa41551a30e30af803` | 2026-07-16 |
| `actions/checkout` | `v4` (old, in history only, `an-ts` squash `7b4849b`) | history | `11d5960a326750d5838078e36cf38b85af677262` | 2026-07-16 |
| `actions/setup-node` | `v3` | `an-ts create-releases.yml:27@4368602, not hash-checked`, `is-ts publish-npm.yml:26@3c85fd3`, `hy-ts publish-npm.yml:23@22f83f9` | `3235b876344d2a9aa001b8d1453c930bba69e610` | 2025-04-17 |
| `actions/setup-node` | `v4` | `an-ts publish-npm.yml:21@4368602, not hash-checked` | `49933ea5288caeca8642d1e84afbd3f7d6820020` | 2025-04-02 |
| `astral-sh/setup-uv` | `v5`, with `version: '0.9.13'` | `an-py create-releases.yml:27-29@40155da`, `publish-pypi.yml:17-19` | `d4b2f3b6ecc6e67c4457f6d3e41ec42d3d0fcb86` | 2025-04-16 |
| `pnpm/action-setup` | `v4` | `hy-ts publish-npm.yml:28@22f83f9` | `b906affcce14559ad1aafd4ab0e942779e9f58b1` | 2026-03-11 |
| `stainless-api/trigger-release-please` | `v1` | `an-py create-releases.yml:19@40155da`, same line in `an-ts`, `an-go` | `bb6677c5a04578eec1ccfd9e1913b5b78ed64c61` | 2024-01-22 |

Not pinned in the files: none is referenced by SHA in a Stainless-origin file (the SHA-pinned checkout in
OneBusAway's repo was added by its owner and is not used here). `stainless-api/trigger-release-please` is a hosted
Stainless piece; stainlex does not use it. Rye (`is-py`) is installed by a download from the Rye site, not by an
action. `actions/checkout@v6` is itself UNCONFIRMED as Stainless-origin (section 1).

### 7. What this means for stainlex (input to M6b)

Observed and usable as Stainless evidence:

- release-please config with the field set in section 2, and a manifest of the shape in section 2, read as the repo's
  release state (adoption §5);
- a release PR from `release-please--branches--main--changes--next` into `main`, titled `release: <version>`, with the
  header, a changelog body and a footer; merged by squash or by merge commit;
- tags `v<version>`, one GitHub release per tag with the changelog section, pre-release flagged on `-alpha.N`;
- a `CHANGELOG.md` with the heading, compare-link, group and entry shapes in section 4;
- `release-doctor.yml` running `bin/check-release-environment` on the release PR or pushes, which checks exactly the
  token variables the publish step uses and is an empty list for OIDC;
- `publish-<registry>.yml` triggered by a published release and by hand, with `bin/publish-<registry>` doing build then
  publish, and for npm the dist-tag rule of section 5.4;
- OIDC npm publishing (`id-token: write`, no token, `npm@11.6.2` beside `pnpm publish`) from March 2026;
- no publish step for Go, only a tag.

Hosted and not to be reproduced (P8): `STAINLESS_API_KEY`, `stainless-api/trigger-release-please`, the app footer
text, the `$schema` URL.

### 8. UNCONFIRMED: no Stainless-origin evidence

| Item | Reason |
|---|---|
| Fields of the §5 subset or of release-please configs not in the table of section 2: UNCONFIRMED, not present in any pinned SDK. Any such field keeps `Release/UnsupportedOption` until evidence arrives. This includes any value of `bump-patch-for-minor-pre-major` other than `false` at a pin, any `extra-files` object type other than `json`, `packages` with more than one entry in a Stainless-origin file, and `release-type` values other than `python`, `node`, `go` | Eight configs read; none uses them. The `an-ts` four-extra-package `packages` map is human-touched |
| The `an-ts` multi-package shape: `packages` with five entries, `include-component-in-tag: true`, `scripts/publish-packages.ts`, `bin/replace-internal-symlinks`, the `path` input of `publish-npm.yml`, the `DATA` environment variable, the `chore: release main` title and `<details>` body | Customer-owned or release-squash lines (`23431f1`, `c25200c`, `f09faae`, `7b4849b`). Not Stainless evidence. Applied alike to `is-ts`: its `path` input, `scripts/publish-packages.ts` call and multi-entry `extra-files` are bot-only, so they count; only what is specific to `an-ts` is excluded |
| `actions/checkout@v6` in every workflow of `an-py` and `an-ts` | Arrived in release squashes `9c485f6`, `7b4849b`; the bot-authored earlier shape is `@v4` |
| `an-py publish-pypi.yml:11` (`environment: production-release`) | Added by human PR `e8bd777` (#710); the same line in the other two `an-py` workflows is bot-origin |
| `an-py create-releases.yml` as re-added by `40b39a9` | Author a person, committer the bot app; the content matches the bot-authored earlier shape (`02c3030`, `7f623eb`) apart from the later `uv` lines (`df679ca`, `8871657`, `a627e88`, all bot) |
| What `stainless-api/trigger-release-please` does and how it creates PRs, tags and releases | Action source not read; the repos without `create-releases.yml` (`kn-go`, `hy-go`, `is-py`, `is-ts`, `hy-ts`) still have bot-authored tags and releases |
| What sets the GitHub release pre-release flag, and the effect of `publish.release.prerelease`, `codeflow.release_environment` and `codeflow.publish_packages` on any file here | No `stainless.yml` is public for these SDKs. `production-release` is present in `an-*` and absent in `is-*`, `hy-*`, with no observed link to a key |
| Which of `chore: release main` and the plain header applies to a repo with more than one package | One multi-package repo, human-touched |
| The head-branch pattern for a base other than `main` | One base seen |
| The label of an open release PR | Only closed PRs read |
| How the component name `sdk` in `sdk-v0.85.0` is derived | Not in the config |
| Whether the Python publish via OIDC exists | Both Python publish scripts use a token; no pinned Python fixture has `id-token` |
| Any workflow or script for Maven, NuGet, RubyGems, Packagist, JSR, Terraform, Homebrew, Docker or PGXN | No pinned SDK for these targets; F39's table for them stays at the docs level |
| That publishing is idempotent for a version already on the registry | No script checks for it (section 5.4) |
| Which of the two `release-doctor.yml` trigger shapes is current | Both occur; the files are undated |
| That the `$schema` URL resolves or what it holds | Not fetched |

### 9. Gaps in the pin

- **`an-ts` has no fixture.** The only cached TypeScript Anthropic fixture is `anthropic-sdk-typescript-0.32.1`
  (`52bed05`); the 0.85.0 pin (`4368602`) is named in the [reference SDKs](reference-sdks-v2.md) page but has no
  `reference.json`. The `an-ts` rows above were read through `gh api` at the pinned commit and are not hash-checked.
  Adding a fixture is outside this task (D97 allows fetching only fixtures already in the manifest); a later task can
  add `anthropic-sdk-typescript-0.85.0` with the same include list.
- **`is-py` is pinned between tags** (`12b6674`, 2026-02-05). Its release pull request, `v0.16.0`, is the commit
  `948c291`, one commit earlier.
- **OneBusAway** (`oba-py`, `oba-go`) is not used: its release files carry owner edits (SHA-pinned checkout,
  an upstream `$schema`), so it fails the provenance rule for these files.

**Note, 2026-12-05 (task 597-Q).** `strategies/python.ts` and `node.ts` are pinned at `ea20bc26`: see [implicit version files](release-please-implicit-version-files-v1.md).

<!-- source: 03-stainless-reference/repo-and-release.md -->

## Repos and releases

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records how Stainless managed the repositories behind each SDK:

- the staging and production repos;
- the branch model;
- the custom-code merge algorithm;
- release PRs, changelogs and versioning;
- publishing to each registry.

**Sources.** All retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [PUB] | https://www.stainless.com/docs/sdks/publish/ |
| [CC] | https://www.stainless.com/docs/sdks/configure/custom-code/ |
| [B] | https://www.stainless.com/docs/sdks/test/branches/ |
| [T] | https://www.stainless.com/docs/sdks/test/generated-tests/ |
| [SEC] | https://www.stainless.com/docs/security/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [BCD] | https://www.stainless.com/docs/enterprise/breaking-change-detection/ |
| [LANG] | The per-registry sections of the docs pages /sdks/typescript, /python, /java, /kotlin, /ruby, /php, /csharp, /go, /terraform/, /cli/ and /mcp/docker/ |
| [raw 03] | [Platform and workflow notes](../99-method/raw/03-platform-and-workflow.md), including observed SDK repos |

---

### Staging and production repos

The owning features are [F37](../02-spec/f37-custom-code-preservation.md) and
[F46](../02-spec/f46-stainless-migration.md).

**Before publishing: staging repos.**
- Generated code is pushed to a **staging repo** in the Stainless-owned `stainless-sdks` GitHub org, one repo
  per language [PUB].
- The **config repo** tracks every change to the config and the spec (https://www.stainless.com/docs/quickstart-studio/).

**After publishing: production repos.**
- Code goes to a customer-owned **production repo**, one per language. It can be public or private.
- The production repo is linked through the Stainless GitHub App (`stainless-app[bot]`), set with
  `targets.*.production_repo` (`org/repo#branch`) [PUB][R].
- A Terraform provider repo must be named `terraform-provider-<name>`.
- When a production repo is linked, the custom code in the staging repo is copied into it. After that, custom
  code may be added to either repo [CC].

**Stainlex** has no staging repo. Generation writes straight into the user's repo
([P8](../01-principles/principles.md)).

### Branch model

| Branch | Lives in | Role | Source |
|---|---|---|---|
| `generated` | SDK repo | Pure generator output; never edited | [PUB][CC] |
| `next` | SDK repo | Integrated branch, holding generated plus custom code. It exists once a production repo is linked; before that, `main` plays this role | [CC] |
| `main` (or the branch from `production_repo`) | SDK repo | Release target | [PUB] |
| `release-please--*` | SDK repo | Release PR branch, based on `next` | [PUB] |
| `codegen/<b>`, `integrated/<b>`, `<b>` | SDK repo | Per config branch: generated only, then plus inherited custom code, then plus branch-only custom code. Only `<b>` is for humans | [CC] |
| `generated--merge-conflict`, `integrated--merge-conflict` | SDK repo | Created for conflict PRs | [raw 03] |
| `main`, `preview/<ref>`, `preview/base/<ref>` | Config repo | Config `main` and the PR preview branches | [raw 03] |

Branches no one may edit or force-push: `generated`, `codegen/**` and `integrated/**`. The integrated branch
must only ever be fast-forwarded [CC].

### Custom-code merge algorithm

1. **Commit.** Each codegen run commits its output to `generated`.
2. **Append.** The change is appended to the head of the integrated branch, leaving custom commits in place.
   [raw 03] describes this step as a git cherry-pick.
3. **Merge.** If the generated change touches lines a human edited, Stainless runs a **semantic three-way
   merge** (an AST-based merge) [CC].
4. **Escalate.** If that merge fails, Stainless opens a **conflict PR** (Stainless called it a "merge conflict PR"). While it is open, Stainless stops
   updating the integrated branch, and so stops updating the release PR. Merging the PR resolves the conflict
   [CC].
5. **Branch builds.** Custom code from the parent branch is included. Commits may be squashed. On merge, branch
   custom code is copied to the parent, and conflict resolutions are replayed with a rerere-style mechanism
   [CC][raw 03].

**Guidance from [CC]:**
- Prefer config over custom code.
- Put new code in new files (`src/lib`, `examples/`).
- Use Conventional Commits.
- Use `keep_files` for files that codegen would otherwise delete.

**Inspecting custom code.** All custom code is shown by `git diff generated..next` [raw 03].

**Stale release PRs.** A release PR left open for more than 60 days also pauses codegen. This was seen in a
bot note and is UNCONFIRMED as policy [raw 03].

**Stainlex** implements this algorithm in [F37](../02-spec/f37-custom-code-preservation.md).

### Release PRs, versions and changelog

The owning feature is [F38](../02-spec/f38-versioning-and-release.md).

**The release PR.**
- Every change to `next` updates a release PR against `main`, titled `release: X.Y.Z`.
- Stainless never merges it unreviewed, so the customer decides how often to release [PUB].
- Editing the PR title overrides the version, pre-release tags included.

**Versioning.**
- The first release is `0.1.0-alpha.1`.
- Bumps follow Conventional Commits:
  - `feat` → minor
  - `fix` → patch
  - breaking (`!`) → major, but only once the version is ≥ 1.0.0 [PUB]
- `docs` commits also produce a release [raw 03].

**Recommended progression** [PUB]:
1. Alpha or beta while diagnostic errors remain.
2. `0.0.x` while warnings remain. The step after alpha is usually `0.0.1`.
3. `0.x.y` while notes are unacknowledged.
4. `1.0.0` once all of the above are clean.

**Leaving alpha.** Set the version in the PR title. If there is no release PR, push an empty Conventional
Commit to `next` [PUB].

**Changelog.**
- release-please writes `CHANGELOG.md`, grouped by commit type [raw 03].
- The repo carries `release-please-config.json` and `.release-please-manifest.json` [raw 03].
- Config keys: `targets.*.publish.release.{branch, prerelease}` and the `codeflow.*` keys [R].

**Dependency security.**
- Stainless scans generator dependencies and ships fixes through the normal release PR flow.
- Customers are expected to merge release PRs regularly [SEC].

**Breaking-change detection.**
- `codeflow.detect_breaking_changes` compiles the previous release's public-API tests against the new SDK.
  Failures are reported as likely breaking changes.
- It was Enterprise-only and worked in GitHub only; Studio support was planned [R][BCD].
- Stainlex's equivalent is [F41](../02-spec/f41-breaking-change-detection.md).

### Repo artefacts

These files were observed in SDK repos. They are UNCONFIRMED as universal [raw 03][T]:

- `.stats.yml`, containing `configured_endpoints`, `openapi_spec_url`, `openapi_spec_hash` and `config_hash`
- `api.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `SECURITY.md`
- workflows: `.github/workflows/ci.yml`, `publish-<registry>.yml`, `release-doctor.yml`,
  `detect-breaking-changes.yml`
- scripts: `scripts/bootstrap`, `lint`, `test`, `mock`, `format`

The `./examples` directory belongs to the customer and is never touched by codegen [T].

### Publishing per registry

Publishing is owned by [F39](../02-spec/f39-publishing.md). Each publish runs in a GitHub workflow in the
production repo when the release PR is merged.

| Registry | Config | Credentials | Source |
|---|---|---|---|
| npm | `publish.npm: true`, or `{auth_method: oidc}` | Trusted publishing (OIDC) through `publish-npm.yml` after a first manual publish; otherwise `NPM_TOKEN` (granular tokens expire after 90 days) | [LANG] |
| JSR | `publish.jsr` | OIDC by default; `JSR_TOKEN` when `use_access_token: true` | [LANG] |
| PyPI | `publish.pypi` | OIDC (needs uv and edition `python.2025-11-20` or later), otherwise `PYPI_TOKEN`. Without OIDC, `Python/PublishingWithoutOIDC` is raised | [LANG] |
| Maven Central | `publish.maven`, `sonatype_platform` | `SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD`; namespace verified by DNS TXT | [LANG] |
| Go | none | Nothing to configure: the module is served from the git tag (`v…`) through the Go proxy. The repo must be public | [LANG] |
| RubyGems | `publish.rubygems` | `GEM_HOST_API_KEY` | [LANG] |
| Packagist | `publish.packagist` | `PACKAGIST_USERNAME`, `PACKAGIST_SAFE_KEY`; public repo only | [LANG] |
| NuGet | `publish.nuget` | `NUGET_API_KEY`; optional strong naming | [LANG] |
| Terraform Registry | `publish.hashicorp_registry` | HashiCorp GitHub App; `GPG_SIGNING_KEY` and `GPG_SIGNING_PASSWORD` (RSA or DSA keys, not ECC); GoReleaser | [LANG] |
| Homebrew / GitHub Releases (CLI) | `publish.homebrew.tap_repo` | `HOMEBREW_TAP_GITHUB_TOKEN`. Optional macOS notarisation: `MACOS_SIGN_P12`, `MACOS_SIGN_PASSWORD`, `MACOS_NOTARY_KEY`, `MACOS_NOTARY_KEY_ID`, `MACOS_NOTARY_ISSUER_ID` | [LANG] |
| Docker (MCP) | `mcp_server.publish.docker` | `DOCKERHUB_TOKEN` secret and a `DOCKERHUB_USERNAME` repo variable | [LANG] |
| PGXN (SQL) | `publish.pgxn` | UNCONFIRMED | [LANG] |
| GitHub Releases (any target) | `publish.github.release_assets` | Repo token | [R] |

**Release environment.** `codeflow.release_environment`, or a per-registry `release_environment`, runs the
publish in a protected GitHub environment [R].

**Preview packages.** Hosted preview packages were Stainless-only infrastructure:
- `pkg.stainless.com` tarballs for npm and Python;
- a staging Maven repo per Java build (2026-02).

They disappear with the hosted service ([platform workflow](platform-workflow.md)).

### Open items (UNCONFIRMED)

- The default release-please changelog sections.
- The exact cherry-pick versus semantic-merge sequence.
- The 60-day pause.
- PGXN secrets.

<!-- source: 03-stainless-reference/sdk-runtime-features.md -->

## SDK runtime features

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page describes the behaviour that every Stainless-generated SDK
shared, whatever its language. Stainlex treats that behaviour as the **target contract**
([F20](../02-spec/f20-target-contract.md), [P7](../01-principles/principles.md)).

Per-language detail is on the [target pages](targets/index.md). The config keys are on
[config reference — client and runtime](config-reference-client-and-runtime.md).

**Sources.** All were retrieved 2026-10-28. Archive copies are at `https://web.archive.org/web/2026*/<url>`.

| Key | Source |
|---|---|
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [P] | https://www.stainless.com/docs/sdks/configure/pagination/ |
| [ST] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |
| [WH] | https://www.stainless.com/docs/sdks/configure/webhooks/ |
| [U] | https://www.stainless.com/docs/sdks/configure/unstable-or-undocumented-endpoints/ |
| [V] | https://www.stainless.com/docs/design/runtime-request-validation/ |
| [OR] | https://www.stainless.com/docs/openapi/requirements/ |
| [R] | https://www.stainless.com/docs/reference/config/ |
| [RM] | Generated READMEs, as observed in [raw 02](../99-method/raw/02-sdk-runtime-and-targets.md): lithic-node, lithic-python, lithic-go and openai-python |

Claims sourced only from [RM] describe what particular customer SDKs did. They are not documented generator
guarantees.

---

### Summary of defaults

| Behaviour | Default | Source | Stainlex |
|---|---|---|---|
| Retries | 2 (3 attempts in total) | [C], [R] | [F12](../02-spec/f12-retries-timeouts-idempotency.md) |
| Backoff | Exponential, starting at 0.5 s, capped at 8 s, with 25 % jitter | [C] | F12 |
| Retried conditions | Connection errors, 408, 409, 429, ≥500 | [C] | F12 |
| Timeout | 60 s (`PT60S`) | [C], [R] | F12 |
| Idempotency key | `stainless-retry-<uuid>` on every non-GET request, in the configured header | [C] | F12 |
| Query encoding | Nested objects as brackets, arrays as comma-separated | [R] | [F19](../02-spec/f19-serialisation-and-presence.md) |

**Note, 2026-11-07 (M2a task 30), beside the idempotency row.** The observed form of the key is
`stainless-node-retry-<uuid4>`, not the docs' `stainless-retry-<uuid>`: Anthropic's TypeScript SDK 0.85.0 writes
it ([evidence row 4](typescript-output-observed.md#m2a-runtime-evidence-2026-11-06); `client.ts:507`), and the
conformance scenario `f12-acceptance-5` asserts `^stainless-node-retry-` against stainlex's TypeScript SDK. The
docs' text in the row stays as recorded.

### Authentication

- **Where it comes from.** The spec's `security` and `securitySchemes`, which can be overridden in config.
  Credentials normally come from client options that read environment variables [C].
- **Supported schemes** [C]:
  - HTTP Bearer
  - API key in a header
  - HTTP Basic, with options that take the roles `username` and `password`
  - several API keys at once, all of them sent when all are provided
  - optional auth, written as an empty `{}` security entry
  - a custom `Authorization` prefix, set with `x-stainless-auth.scheme_keyword`
- **API key in the query string.** `security_schemes.*.in: query` exists in the config schema [R]. How each
  SDK behaves with it is UNCONFIRMED.
- **OAuth 2.0 client credentials.** A paid feature. The SDK fetches the token from `tokenUrl` on the first
  request, caches it, refreshes it when it expires, and retries failures under the normal retry policy [C].
- **OAuth 2.0 authorization code.** Not generated. Users pass a Bearer token and use a third-party OAuth
  library for the flow [C].
- **Per-endpoint security.** From edition `2026-01-30`, the SDK sends only the schemes the operation allows
  ([editions](editions.md)). Owner: [F11](../02-spec/f11-authentication.md).

### Environments and client options

- **Environments.** Named base URLs. The first is the default. Users can also override the base URL, through
  a `<PREFIX>_BASE_URL` environment variable among other routes [R][RM].
- **Client options.** Each option can:
  - read an environment variable;
  - have a default value;
  - be sent as a header, query, body or path parameter;
  - fill a `{var}` in an environment URL.

  In Go, options are request options rather than constructor fields [C]. Owner:
  [F10](../02-spec/f10-client-and-environments.md).

### Retries, timeouts and idempotency

- **Disabling retries.** Users set `max_retries: 0`, or the API responds with `X-Should-Retry: false` [C].
- **Server control.** `X-Should-Retry: true` forces a retry and `false` prevents one. Any other value, or no
  header, means the default rules apply [C].
- **Retry-After.** `Retry-After` (seconds) and `Retry-After-Ms` are honoured when the value is positive and
  under one minute [C].
- **Timeouts.** A timeout raises a timeout error, and timeouts are retried [RM]. Go has no default timeout:
  it relies on `context` deadlines, with a per-attempt `WithRequestTimeout` [RM].
- **Idempotency.** The idempotency header value stays the same across retries of one call. Every SDK lets
  the caller override it [C].
- **Per-method overrides.** `default_request_options.timeout` and `max_retries` [R].
- Owner: [F12](../02-spec/f12-retries-timeouts-idempotency.md).

### Pagination

- **Page types.** `cursor`, `cursor_id` (the recommended choice), `cursor_url`, `offset` and `page_number`.
  `fake_page` also appears in the schema but is never explained [P][R].
- **Helpers.** Every SDK gets an auto-iterator that fetches the next page while looping, plus manual
  helpers: has-next-page, get-next-page and page info [P][RM].
- **Which methods are paginated.** Methods named `list_*` that match a scheme are paginated automatically;
  others opt in with `paginated:` [P].
- Owner: [F13](../02-spec/f13-pagination.md).

### Streaming (SSE and JSONL)

- **Paid at Stainless.** SSE was a paid feature [ST].
- **One endpoint, two modes.** A request parameter (`param_discriminator`, for example `stream`) switches
  the response between JSON and a stream.
  - TypeScript and PHP: an overload taking `stream: true`.
  - Python, Go and others: a separate streaming method, because the return types differ [ST].
- **Always-streaming endpoints** set `param_discriminator: null`.
- **Event handling.** Events go through the ordered `streaming.on_event` handlers: `yield`, `done` (drain
  the rest and ignore it), `error`, `break` and `continue` [ST].
- Owner: [F14](../02-spec/f14-streaming-and-websockets.md).

### WebSockets

- **Status.** Experimental, TypeScript and Python only, declared with a method of `type: websocket` [R][WS].
- **Events.** Client and server events are discriminated unions.
- **Python helpers.** Python generates helpers named from `event_name_separator`.
- **Limit.** One WebSocket method per resource.
- **Optional dependencies.** WebSocket dependencies are optional unless
  `settings.require_websocket_dependencies` is set [WS][R].
- Owner: F14.

### File uploads and binary responses

- **Declaring uploads.** Uploads come from `multipart/form-data` properties declared with
  `type: string, format: binary` [C].
- **Language helpers.** Each language accepts its usual file values [C][RM]:
  - TypeScript: streams, `File` and fetch `Response`, plus `toFile`.
  - Python: bytes, file objects, `PathLike`, or a tuple.
  - Go: `io.Reader`.
  - Java and Kotlin: `Path`, `InputStream` or `byte[]`.
  - Ruby: `Pathname` or `StringIO`.
- **Arrays.** `multipart_settings.array_format` controls how arrays are encoded.
- Owner: [F15](../02-spec/f15-file-uploads.md).

### Errors

The error hierarchy observed in [RM] has one base API error. Under it sit a connection error, which has a
timeout subclass, and a status error. The status error has these subclasses:

| Status | Class |
|---|---|
| 400 | BadRequest |
| 401 | Authentication |
| 403 | PermissionDenied |
| 404 | NotFound |
| 409 | Conflict |
| 422 | UnprocessableEntity |
| 429 | RateLimit |
| ≥500 | InternalServer |
| other | a generic status error |

Language differences:
- Go returns a single `*Error` with request and response dump helpers.
- Java, Kotlin and C# add IO, retryable and invalid-data exceptions.

The class names differ slightly from language to language. Owner: [F16](../02-spec/f16-errors.md).

### Webhooks

- **Paid at Stainless** [WH].
- **What is generated.** A `webhook_unwrap` method parses a payload into the event union from the spec's
  `webhooks` section, using a `discriminator`.
- **Verification.** When `webhook_key_opt` names a client option, the method first verifies the Standard
  Webhooks signature: HMAC-SHA256 over the `webhook-id`, `webhook-timestamp` and `webhook-signature`
  headers. The key encoding defaults to base64.
- **Unverified variant.** Setting `webhook_key_opt: null` produces a method that does not verify.
  Customers often shipped both variants [WH][R].
- Owner: [F17](../02-spec/f17-webhooks.md).

### Escape hatches

| Facility | Behaviour | Source |
|---|---|---|
| Raw responses | Access to headers, status and the raw body alongside the parsed value, for example `.withResponse()` (TS), `.with_raw_response` (Python), `WithResponseInto` (Go), `withRawResponse()` (JVM). A request ID is read from `x-request-id`. | [RM] |
| Undocumented endpoints | Generic `get`/`post`/`request` methods on the client call any path. Stainless recommends this for unstable endpoints rather than putting them in the SDK. | [U][RM] |
| Extra params | Extra headers, query and body fields on any call, for example Python `extra_*`, Go `WithJSONSet` and JVM `putAdditional*`. Unknown response fields are kept (`model_extra`, `ExtraFields`). | [RM] |
| Per-call options | Override retries, timeout and headers on a single call. | [RM] |
| Custom HTTP client | TS `fetch`/`fetchOptions`, Python httpx client, Go `WithHTTPClient` plus middleware, JVM pluggable client (OkHttp by default), PHP PSR-18. | [RM] |
| Logging | A `<PREFIX>_LOG` environment variable. TS also has `logLevel` and accepts a custom logger, with auth headers redacted. | [RM] |

Owner: [F18](../02-spec/f18-escape-hatches.md).

### Platform headers

Every SDK sends these headers on every request [C]:

| Header | Meaning |
|---|---|
| `X-Stainless-Arch` | CPU architecture |
| `X-Stainless-Lang` | SDK language |
| `X-Stainless-OS` | Operating system |
| `X-Stainless-Package-Version` | SDK version |
| `X-Stainless-Runtime` | Runtime name |
| `X-Stainless-Runtime-Version` | Runtime version |
| `X-Stainless-Retry-Count` | 0 for the first attempt, then 1, 2 and so on |
| `X-Stainless-Timeout` | Overall timeout in seconds, only when set |
| `X-Stainless-Read-Timeout` | Per-chunk read timeout, only when set |

Language extras:
- Python adds `X-Stainless-Async`.
- Java and Kotlin add `X-Stainless-Kotlin-Version` and `X-Stainless-OS-Version`.
- MCP servers add `X-Stainless-MCP: true`.

`client_settings.omit_stainless_headers` suppresses every header in this section. It exists for APIs with
strict header allow-lists, and it costs the API owner the client telemetry [C]. Stainlex keeps the
mechanism but never phones home ([P8](../01-principles/principles.md)). Owner: F18.

### Serialisation, nullability and validation

- **Nullable versus omitted.** SDKs distinguish a field that was omitted from one sent as null [RM]:
  - Python uses `None` plus `model_fields_set`.
  - Go v2 uses `param.Opt` and `omitzero`.
  - Java and Kotlin use `JsonField` and `JsonMissing`.
- **Enums are open.** Unknown values are tolerated [RM].
- **Defaults are not sent.** Schema `default` values are never sent unless the schema sets
  `x-stainless-useDefault`. `readOnly` fields are left out of request types [OR].
- **No runtime request validation.** Requests are checked only by the type system, not at runtime. Stainless
  gave four reasons: code size, performance, forward compatibility, and the need to send undocumented values [V].
- **Response validation.** Java and Kotlin validate lazily, with an opt-in `validate()` [RM]. Strict
  response validation in Python is UNCONFIRMED.
- Owner: [F19](../02-spec/f19-serialisation-and-presence.md).

### Async

| Language | Async model [RM] |
|---|---|
| Python | A separate async client, with an optional aiohttp backend |
| Java | `.async()`, returning `CompletableFuture` |
| Kotlin | `suspend` functions, with `Flow` for paging |
| TypeScript, C# | Async throughout |

### Open items (UNCONFIRMED)

- Query-string API keys at runtime.
- TypeScript `defaultHeaders` and `defaultQuery` options.
- Strict validation in Python.
- Per-language default timeouts for PHP and C#.
- The purpose of `client_settings.response_headers`.

**Status note, 2026-11-06 (M2a step 0).**
- The open item "TypeScript `defaultHeaders` and `defaultQuery` options" is **resolved**: Anthropic's TypeScript
  SDK 0.85.0 has both as public client options
  ([evidence rows 3 and 10](typescript-output-observed.md#m2a-runtime-evidence-2026-11-06)).
- The idempotency row above records the docs' `stainless-retry-<uuid>`. The code form observed in the TypeScript
  SDK is `stainless-node-retry-<uuid4>`, sent on non-GET requests only (evidence row 4; `client.ts:507`). The
  docs' text stays as recorded.

<!-- source: 03-stainless-reference/typescript-output-observed-2.md -->

## TypeScript output observed (continued)

This page continues [TypeScript output observed](typescript-output-observed.md), which reached its page
budget. Its conventions apply: behaviour is paraphrased, nothing beyond identifiers is copied, and plans cite
a row as "AN-M2c row *n*". AN is `@anthropic-ai/sdk` 0.85.0.

### The root exports (2026-11-07, M2c task 118)

Read in the installed AN package's `src/` (lane-d `node_modules`), with no network.

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M2c 11 | **Observed: the client namespace.** After `class Anthropic`, one assignment per top-level resource, in the class's property order, sets the resource class as a static of the client (`Anthropic.Messages = Messages`). Then `export declare namespace Anthropic` holds, in order: `RequestOptions` as an alias of the request-options module's type; `ApiKeySetter`; for each page class an `export import` of the class from the pagination namespace, followed by its params and response types; one `export { … }` block per resource, listing its class and every type its file exports, from names `client.ts` imports one by one from each resource file; and last the shared types, each as `export type X = API.X`. Each resource block follows that resource's own `declare namespace` order, which is not always the `resources/index.ts` order (Models: the page alias `ModelInfosPage` comes before the params there, after them in the index). Stainlex lists the index's order (task 118 pin), writes every entry as an alias through `API` or `Pagination` (AN's form for shared types and page classes) so no resource name can clash with a binding of the client file: a class as `export import`, and every type-only name as `export type`, generic ones keeping their parameters (ruling OD-56), so the namespace also compiles under `isolatedModules`; and also lists the `$client` methods' types the index re-exports, a placement AN has no example of (UNCONFIRMED). Stainlex declares no `ApiKeySetter` type, so it names none | AN `src/client.ts:1072-1082` (class, assignments), `:1084-1321` (namespace: `RequestOptions` `:1085`, `ApiKeySetter` `:1087`, pages `:1089-1096`, shared `:1309-1320`); `src/resources/models.ts:256-269`; `src/resources/index.ts:194-206` |
| AN-M2c 12 | **Observed: `Logger` and `LogLevel`.** `client.ts` re-exports both types from the log utilities, so `<pkg>/client` offers them. AN's `index.ts` re-exports only `BaseAnthropic`, `Anthropic`, `type ClientOptions`, `HUMAN_PROMPT` and `AI_PROMPT` from `./client`, so the root does **not** offer them. Stainlex matches: its client file re-exports both, and its `index.ts` does not (ruling OD-56, which withdrew M2c task 118 amendment 4) | AN `src/client.ts:8`, `src/index.ts:7` |
| AN-M2c 13 | **Observed: the root modules that only re-export.** `api-promise.ts`, `error.ts`, `pagination.ts`, `resource.ts`, `streaming.ts` and `uploads.ts` are each a deprecated `export *` of the same-named `core/` module, the deprecation pointing at `./core/<name>`. `resources.ts` is an `export *` of `./resources/index`, with no deprecation. `version.ts` declares `VERSION`. Stainlex writes all seven re-export modules (the `@deprecated` tag as a block comment rather than AN's one-line form), and `pagination.ts` as the page classes when the SDK has a pagination scheme (ruling T43-b). With `client`, `index` and `version` already written, all ten AN root modules (AN-M2c 6) now resolve | AN `src/api-promise.ts`, `error.ts`, `pagination.ts`, `resource.ts`, `resources.ts`, `streaming.ts`, `uploads.ts`, `version.ts` |

### Runtime files and the client statics (2026-11-10, M3 task 223b)

Read in the installed AN package's `src/` (lane-d `node_modules`), with no network, while triaging the
surface diff's runtime rows. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M3 1 | **Observed: `toFile` is a client static.** After the error-class statics, the base client assigns the uploads module's `toFile` as a static, so `Anthropic.toFile` and `BaseAnthropic.toFile` both reach it | AN `src/client.ts:1066` |
| AN-M3 2 | **Observed: `internal/utils.ts`** is a barrel that `export *`s seven modules of `internal/utils/`: values, base64, env, log, uuid, sleep and query. In AN only hand-written `src/lib/` code imports it | AN `src/internal/utils.ts`; importer `src/lib/transform-json-schema.ts` |
| AN-M3 3 | **Observed: `internal/utils/bytes.ts`** exports `concatBytes` (joins byte arrays in order) and `encodeUTF8` / `decodeUTF8`, each lazily making one shared encoder or decoder. The line decoder and `core/streaming.ts` use them | AN `src/internal/utils/bytes.ts`; importers `src/internal/decoders/line.ts:1`, `src/core/streaming.ts:8` |
| AN-M3 4 | **Observed: `internal/utils/path.ts`** exports `encodeURIPath` (percent-encodes everything outside RFC 3986's path characters), `createPathTagFunction(encoder)` and the tag `path` built from it. The tag encodes values before a `?` or `#` with the encoder and after it as URI components; it throws the SDK's base error, listing each reason and underlining it in the built path, for a `null`, `undefined` or `toString`-less object value and for a whole `.` or `..` segment (plain or `%2e`). Every AN resource file builds its paths with it; AN's `tests/path.test.ts` pins the messages | AN `src/internal/utils/path.ts`; `src/resources/models.ts:9` and the other resource files; `tests/path.test.ts` at tag `sdk-v0.85.0` |
| AN-M3 5 | **Observed: `internal/stream-utils.ts`** holds a second copy of `ReadableStreamToAsyncIterable`, the function `internal/shims.ts` also exports. Nothing in AN's `src/` imports it | AN `src/internal/stream-utils.ts`, `src/internal/shims.ts:64` |
| AN-M3 6 | **Observed: `internal/shim-types.ts`** is type-only: it exports a `ReadableStream` type that is the global one when the type library declares it, else node's `stream/web` one, built with `any` and `@ts-ignore`. `core/streaming.ts` and `internal/shims.ts` import it | AN `src/internal/shim-types.ts`; importers `src/core/streaming.ts:2`, `src/internal/shims.ts:11` |
| AN-M3 7 | **Observed: `resources/top-level.ts`** is empty apart from its header and `export {}`. Whether Stainless writes it for every SDK or only for some config is UNCONFIRMED: this is one data point | AN `src/resources/top-level.ts` |
| AN-M3 8 | **Observed: upload types.** `Uploadable` is `File`, `Response`, a Node read stream or a `BunFile`, a local interface (a `Blob` with an optional `name`), so no Bun type library is needed. `toFile`'s options are `FilePropertyBag`, a copy of the DOM type declared in `internal/builtin-types.ts` | AN `src/internal/uploads.ts:10-12, 37`; `src/internal/builtin-types.ts:85-93`; `src/internal/to-file.ts:86` |
| AN-M3 9 | **Observed: inline shapes.** `buildRequest` resolves to an inline `{ req, url, timeout }`, `prepareRequest` takes an inline `{ url, options }`, `APIPromise`'s constructor takes its parser as an inline function type, and `withResponse` resolves to an inline `{ data, response, request_id }`. `RequestOptions` starts with an optional `method` | AN `src/client.ts:566, 928-931`; `src/core/api-promise.ts:21-28, 70`; `src/internal/request-options.ts` |

Stainlex's runtime re-implements rows 1 to 6 and 8 to 9 typed, with no `any` and no `@ts-ignore`, so its
`shim-types.ts` names the global `ReadableStream` only, and its `stream-utils.ts` holds the function that
`shims.ts` re-exports instead of a second copy. Resource files keep `encodeURIComponent` for path
parameters: switching them to `path` would change request bytes, so it is owned by F21 (phase 2), ruling
OM-12. Following row 7, the writer now always writes `resources/top-level.ts`, as an empty module
(`export {};`) when no client method has types of its own; that it always does so is UNCONFIRMED.

### Runtime internals the baselines' tests pin (2026-12-05, M7 task 636)

Read in the installed AN 0.85.0 `src/` and in hypeman-ts `22f83f9d` (`test/reference/.cache`), with no
network, while classifying parity rows H1 (hypeman) and A3 (anthropic). Both pins carry every row, so these
were a divergence of stainlex's runtime from its own cited edition, not a version difference. Paraphrased.

| Row | Observed behaviour | Location (AN 0.85.0; hypeman has the same) |
|---|---|---|
| AN-M7 1 | `toBase64` takes text, bytes, `null` or `undefined` (the last two give `''`); `fromBase64` decodes to bytes | `internal/utils/base64.ts:6`, `:24` |
| AN-M7 2 | `findDoubleNewlineIndex` gives the index after the first `\n\n`, `\r\r` or `\r\n\r\n`, else -1. The line decoder holds a line ended by `\r` until a later `\r` or `\n` arrives | `internal/decoders/line.ts:106`, `:20-75` |
| AN-M7 3 | `ReadableStreamFrom` streams an iterable or async iterable; the client sends an async iterable, or an iterator with its own `next`, through it, with no body headers | `internal/shims.ts:38`; `client.ts:1028-1034` |
| AN-M7 4 | `ResponseLike` is `{ url, blob() }`. `toFile` checks `File` first, reads a string as contents, and for anything else says `Unexpected data type: <type>; constructor: <name>; props: [...]` | `internal/to-file.ts:57`, `:83-160` (`:146`) |
| AN-M7 5 | `createForm(body, fetch)` and `multipartFormRequestOptions(opts, fetch)` take the client or a `fetch`; a missing `File` says `` `File` is not defined as a global, which is required for file uploads. `` | `internal/uploads.ts:83-126`, `:14-25` |
| AN-M7 6 | `stringifyQuery(query)` takes one argument | `internal/utils/query.ts:8` |
| AN-M7 7 | A bad log level warns `<source> was set to "<value>", expected one of [...]`; a parsed body logs the debug line `[<id>] response parsed` | `internal/utils/log.ts:36`; `internal/parse.ts:63-72` |
| AN-M7 8 | The SSE decoder dispatches an event that has data **or** a non-empty `event:` line, so `event: ping` with no data is dispatched with empty data | `core/streaming.ts:304` |

Stainlex follows each row in its own idiom (task 636). Where it keeps its own behaviour: the parsed-body
debug line prints neither the body nor the URL, a data-less event still reaches no `Stream` handler, and
the `File` message adds an upgrade hint only on Node.js older than 20. **Not followed:** hypeman also vendors
neoqs as `internal/qs` (`src/internal/qs/README.md`), which AN does not; M2-Q38 chose not to vendor it, and
what makes Stainless vendor it is UNCONFIRMED (hypeman has deepObject query parameters, AN and believe have
only primitive ones).

**Note, 2026-12-05 (M7 parity round 2).** qs is now followed for an SDK with a non-primitive query parameter, on
the trigger above (still UNCONFIRMED): hypeman-ts `22f83f9d` `src/internal/qs/` and `src/internal/utils/query.ts`
(`qs.stringify(query, { arrayFormat: 'comma' })`); believe-typescript `e335bef3` `src/internal/utils/query.ts` (a
primitive-only encoder, no qs). See [F19, 2026-12-05](../02-spec/f19-serialisation-and-presence.md).

### Public surface the hypeman baseline pins (2026-12-05, M7 task 639)

Read from the hash-checked reference cache, no network, while working hypeman-ts check 2 (rows H4 and H5).
"H" is hypeman-ts `22f83f9d`; AN is anthropic-sdk-typescript 0.85.0 `43686025`; G is grid-js-sdk `f876a478`; I is
isaacus-typescript `3c85fd30`; B is believe-typescript (`253f2634` before, `e335bef3` after its "enable tree
shaking" commit); K, C and F are keycard-ts `85b7fd2e`, chunkify-typescript `79c40f39` and finch-api-node
`12469f56`; CF is cloudflare-typescript `6dbe1fc4`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| H-M7 1 | The client's hooks name their parameters `buildRequest(inputOptions, { retryCount = 0 })`, `prepareOptions(options)`, `prepareRequest(request, { url, options })` and `validateHeaders({ values, nulls })`, in H and AN alike | H `src/client.ts:295,351,359,673`; AN `src/client.ts:453,558,566,928` |
| H-M7 2 | A positional path argument is the wire name camelCased with its initialisms upper-cased, a camelCase wire name included: `{snapshotId}` is `snapshotID`, `{volumeId}` is `volumeID` | H `src/resources/snapshots.ts:35,52`, `src/resources/instances/volumes.ts:22,42` |
| H-M7 3 | `static toFile = Uploads.toFile;` carries no type annotation. Reading the source, that types the static as the function; the published declarations (the M2 parity check's reference) say `typeof toFile`, as stainlex's annotated static does. The two are the same type, so it is a difference of the surface readers, not of the API; stainlex keeps its annotation, which the M2 check pins (task 639) | H `src/client.ts:805` |
| H-M7 4 | A raw `application/gzip` request body (`type: string`) is typed `string \| ArrayBuffer \| ArrayBufferView \| Blob \| DataView` (the `BlobPart` union), not `Uploadable`, and is sent as is; the method's own example passes `fs.createReadStream(...)`, which that type does not accept | H `src/resources/volumes.ts:61-79`, `src/internal/uploads.ts:6` |
| H-M7 5 | A `text/event-stream` success response with no `streaming` block is still a stream: `APIPromise<Stream<BuildEvent>>`, `Accept: text/event-stream`, `stream: true`, and the query argument `\| undefined = {}` (no `\| null`). An event schema of `type: string` is declared as `InstanceLogsResponse = string`. Hypeman-go streams the same two methods | H `src/resources/builds.ts:50-61`, `src/resources/instances/instances.ts:128-139,790`; hypeman-go `build.go:89`, `instance.go:135` |
| H-M7 6 | An inline object held as a map's values in a params type is declared in the params namespace under the property's name, with its own nested objects under it: `credentials?: { [key: string]: InstanceCreateParams.Credentials }`, then `Credentials.Inject`, `Inject.As`, `Credentials.Source` | H `src/resources/instances/instances.ts:822,915-960` |
| H-M7 7 | A model named like a resource class keeps its name. In the resource's own file the class and the interface share it (`class Resources` and `interface Resources`, declaration merging), and the namespace re-exports the type. A model named like a sub-resource class of its resource (`SnapshotSchedule` beside `instances.snapshot_schedule`) keeps the name in the parent's namespace; the sub-resource class is then neither assigned (`Instances.X = X`) nor exported there, and its file reaches the model as `InstancesAPI.SnapshotSchedule` | H `src/resources/resources.ts:7,281,316-330`; `src/resources/instances/instances.ts:7-8,23,670,1136-1195`; `src/resources/instances/snapshot-schedule.ts:4,36`; `src/resources/instances/index.ts` |
| H-M7 8 | A declared model used in both a request and a response is one type: `AutoStandbyPolicy` types `Instance.auto_standby` and `InstanceCreateParams.auto_standby` alike. No `…Param` type is declared in H, G, I, B, K, C or F; only CF declares pairs from one schema (`CORSHeaders`/`CORSHeadersParam`) | H `src/resources/instances/instances.ts:245,388,808`; CF `src/resources/zero-trust/access/applications/applications.ts:2574,2617` |
| H-M7 9 | With one security scheme, `authHeaders` returns its header inline and there is no per-scheme helper (H, I, B); with two or more, each scheme has a protected helper (AN, G, K, C, F) | H `src/client.ts:299-301`; I `src/client.ts:213-215`; B `src/client.ts:359-361@e335bef`; G `src/client.ts:355-373` |
| H-M7 10 | A config with one environment writes no `environment` option and no `environments` map; `#baseURLOverridden` compares with the one URL (H, I, G) | H `src/client.ts:287-289`; I `src/client.ts:202`; G `src/client.ts:343` |
| H-M7 11 | `getAPIList` and `requestAPIList` are written only beside pagination: H and I (no `pagination.ts`) have neither; AN, G, B, C and F have both | G `src/client.ts:652`; B `src/client.ts:623@e335bef` |
| H-M7 12 | `_options` is `private` in H, G, I, B (both pins), K, C and F; AN has it `protected`, and so does OA `cf810ed5` (H-M7 16), which this row first missed | G `src/client.ts:255`; I `src/client.ts:129`; OA `src/client.ts:395` |
| H-M7 13 | No `Base<Client>` class: the client class holds the request loop itself in H, I, G, K, C, F and B before tree shaking; `BaseBelieve` appears with tree shaking (`src/tree-shakable.ts`), and AN has `BaseAnthropic` with no `tree-shakable.ts`. What makes AN split is UNCONFIRMED | AN `src/client.ts:352,1072`; B `src/client.ts:247@253f263` |
| H-M7 14 | Errors carry no `requestID` and `APIPromise` resolves to `T`, not `WithRequestID<T>`, in H, I, G and B; AN has both, and so does OA `cf810ed5` (H-M7 16), which this row first missed; no spec of these declares a `request-id` header, so the trigger is UNCONFIRMED | AN `src/core/error.ts`; OA `src/core/error.ts:24,30` |

### The conflict rows against editions and dates (2026-12-05, M7 task 639, round 4b)

Read from the hash-checked caches, no network but `pnpm reference:fetch openai-node-7.0.0`. OA is openai-node 7.0.0
`cf810ed5` (its `client.ts`, `core/` and `internal/` only, as its pin includes). Generation dates are the pins'
`CHANGELOG.md` heads or the dates recorded in [reference SDKs v2](reference-sdks-v2.md) and
[typescript-output-observed](typescript-output-observed.md): I `3c85fd30` 2026-02-04, G `f876a478` 2026-02-05, AN
`43686025` 2026-04-07, H `22f83f9d` 2026-04-08, OA `cf810ed5` 2026-07-27, CF `6dbe1fc4` 2026-10-03. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| H-M7 15 | The conflict rows (H-M7 8, 12, 13, 14) do not follow the config `edition`. Only three TS pins have a public config: H and G name `edition: 2025-10-10` with `typescript.2025-10-10`, and I names none (so `2025-10-08`). All three agree on all four rows across those two editions, and no top-level or TypeScript edition in [editions](editions.md) touches the client class, `_options`, `requestID` or the `…Param` types. AN's config is derived by stainlex and OA's and CF's are not public, so their editions are unknown | `test/fixtures/config/real/kernel-hypeman-9f6b1712/stainless.yml:6,28`; `lightsparkdev-grid-api-30fbd622/stainless.yml:6,24`; `isaacus-dev-openapi/stainless.yml` |
| H-M7 16 | OA, the newest TS pin that carries `client.ts` and `core/`, writes `export class OpenAI` with no base class and no `tree-shakable.ts`, `protected _options`, errors with a `requestID` read from `x-request-id`, and `APIPromise<T> extends Promise<WithRequestID<T>>`. The files carry the Stainless banner, but the `_options`, `requestID` and `WithRequestID` lines' authorship was not checked line by line (no git history offline; f11 already refused one human-patched line of this `client.ts`), so those three are UNCONFIRMED as generator output; AN agrees on all three | OA `src/client.ts:378,395`, `src/core/error.ts:24,30`, `src/core/api-promise.ts:17` |
| H-M7 17 | An SDK with no pagination ships neither `src/core/pagination.ts` nor `src/pagination.ts`, and its client has no `getAPIList` or `requestAPIList` (H-M7 11) | H and I `src/core/` (`api-promise.ts`, `error.ts`, `resource.ts`, `streaming.ts` in H, `uploads.ts`) |

Stainlex follows these, by controller ruling 3 of task 639 round 4b (newest pin for the latest edition, the older forms
recorded as measured version differences): no `Base<Client>` without `enable_treeshaking` (OA, H, I, G, K, C, F; B
splits only with tree shaking, AN is the older form); `protected _options` and `requestID` stay (OA, AN, UNCONFIRMED per H-M7 16; H, I, G and B
are the older form); the `…Param` pairs stay (CF, the newest pin with resource files; H, G, I, B, K, C and F are the
older form). The dates do not order these forms either (AN and H are a day apart), so whether Stainless decided them
per customer rather than per generator version is UNCONFIRMED; no pinned file says.

### Nullable components and the anthropic check 1 rows (2026-12-06, M7 parity round 5)

Read from the hash-checked caches with no network: AN is the installed `@anthropic-ai/sdk` 0.85.0 `src/` (tests
pinned at `43686025`), H is hypeman-ts `22f83f9d`, PY is anthropic-sdk-python `40155dac`, HG is hypeman-go
`8dd4897f`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M7 9 | A component that is itself nullable is declared without `null`, and each object property that `$ref`s it takes `null`. AN's only nullable component, `BetaIterationsUsage` (`anyOf` of an array and `type: null`), is `type BetaIterationsUsage = Array<…>`, and both uses read `iterations: BetaIterationsUsage \| null`. H's `GPUResourceStatus` (an object with `nullable: true`) is an `interface`, and its use reads `gpu?: GPUResourceStatus \| null`. PY and HG put the null at the use too (`Optional[BetaIterationsUsage]` over a non-optional alias; `api:"nullable"` on `GPU`). Every pin's nullable component is used only as object properties. Stainlex follows the rule in the shared model for exactly that case (parity round 5, its fix rounds 1 and 2). A nullable component with any other use (a method response, a request body, a union variant, an array item) keeps the form before round 5: the declaration carries the `null` and no use doubles it. That mixed-use form is kept because no pin shows one (UNCONFIRMED). The same holds for a declared model that also covers `deduplicate` entries, and for any use the spec walk cannot place by position (fix round 3) | AN `src/resources/beta/messages/messages.ts:1163,1572,3027`; H `src/resources/resources.ts:88,299@22f83f9d`, spec `hypeman-9f6b1712-openapi.yaml:1306-1309,1677`; PY `src/anthropic/types/beta/beta_iterations_usage.py:16`, `beta_usage.py:30`, `beta_message_delta_usage.py:22@40155dac`; HG `resource.go:357-358@8dd4897f` |
| AN-M7 10 | AN's `src/tools/memory/node.ts` carries no generated-file banner, so it is custom code (D103 item 2), beside `src/lib`, `src/helpers` and `src/_vendor`. Every other banner-less AN file is one of the runtime files stainlex already writes | AN `src/tools/memory/node.ts:1` |
| AN-M7 11 | AN's `tsconfig.json` compiles with `module: commonjs` and `moduleResolution: node`, as the TypeScript writer's own tsconfig does. Under it a subpath import of a package with a catch-all `typesVersions` (`@modelcontextprotocol/sdk` 1.24.2 maps `*` to `./dist/esm/*`) resolves through that map on a `node_modules` lookup; a `paths` mapping to the same directory does not apply it | AN `tsconfig.json:7-8@43686025`; `packages/targets/typescript/src/constants/sdk-compiler-options.constant.ts:17` |
| AN-M7 12 | Members that AN adds by hand inside banner-carrying generated files: `messages.stream` and `.parse`, `beta.messages.stream`, `.parse` and `.toolRunner` with the `BetaToolRunner` and `ToolError` re-exports, and `APIError#type` (typed by the shared `ErrorType`). The baseline's tests use them, so check 1 fails without them; stainlex writes none (M3 rules `hand-written-methods` and `error-type-field`, phase 2) | AN `src/resources/messages/messages.ts:124,154`; `src/resources/beta/messages/messages.ts:19-23,163,183,226-236,4118`; `src/core/error.ts:22-23` |

### An unconfigured event stream in `api.md` (2026-12-06, H5)

Read from the hash-checked reference cache, no network. H is hypeman-ts `22f83f9d`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| H-M7 18 | `api.md` lists the plain-`string` event type of an unconfigured event stream (H-M7 5) under its resource's Types, `InstanceLogsResponse`, after `InstanceListResponse`. The method line shows the event's own type, not `Stream<…>` and not the alias: `logs(id, { ...params }) -> string` and `events(id, { ...params }) -> BuildEvent`. The TypeScript writer follows both, and H-M7 5's source form, for such a method. How Stainless shows a *configured* always-streaming method in `api.md` stays UNCONFIRMED (no pin has one); stainlex keeps `Stream<Event>` there | H `api.md:48,58,197`; `src/resources/instances/instances.ts:128-139,790`; `src/resources/builds.ts:50-61`; config `test/fixtures/config/real/kernel-hypeman-9f6b1712/stainless.yml:98` (no `streaming` block) |

### Related

- [TypeScript output observed](typescript-output-observed.md): AN-M2c rows 1 to 10 and every earlier row.
- [TypeScript target](targets/typescript.md): the target's keys and editions.

<!-- source: 03-stainless-reference/typescript-output-observed.md -->

## TypeScript output observed in public Stainless SDKs

Stainlex is an open-source SDK generator with the full functionality of Stainless that reads an unchanged
`stainless.yml`. The Stainless docs describe what a key means, but they rarely show the TypeScript it
produces. This page records the TypeScript shapes seen in public Stainless-generated SDKs, so the
TypeScript target ([F21](../02-spec/f21-typescript.md)) can match them. Everything here is paraphrased:
it describes the generated code and does not copy it.

Raw notes and dead ends are in [raw evidence 09](../99-method/raw/09-m1b-research.md).

### Sources

| Tag | SDK, ref | Licence | Spec compared against |
|---|---|---|---|
| AN | `@anthropic-ai/sdk` 0.85.0, tag `sdk-v0.85.0` | MIT | the exact spec the parity case uses |
| O7 | `openai-node` tag `v7.0.0` (2026-07-27) | Apache-2.0 | `openai/openai-openapi` at b9fc3bcf, a nearby public commit |
| CF | `cloudflare-typescript` at 6dbe1fc4 (2026-10-03) | Apache-2.0 | `cloudflare/api-schemas` at 37e7a4ae, a nearby public commit |
| KN | `knock-node` at 10719a5a (2026-10-20) | Apache-2.0 | the public `knocklabs/docs` `stainless.yml` |
| IS | `isaacus-typescript` at aece630c (2026-08-25) | Apache-2.0 | the public `isaacus-dev/openapi` `stainless.yaml` |

Every file read carries Stainless's generated-by header.

**Nearby specs.** O7 and CF were generated from specs that are not public, so they were compared with the
nearest public commit. A shape observed that way is good evidence, but a name taken from a `title` in
such a spec is not.

**openai-node after `v7.0.0`.** Later releases of openai-node are generated by another tool, called
"Castiron", so none of them is used here.

Retrieved 2026-11-02.

---

### Types

| Input | TypeScript observed | Source |
|---|---|---|
| String `enum` (`StopReason`) | A union of string literals, with no widening | AN |
| `anyOf` of `{type: string}` and `const`s (`Model`) | The literals, then `\| (string & {})` last, although the string came first in the spec | AN |
| A string widened beside literals in another schema | `(string & {})` written **first** (`size?: (string & {}) \| '1024x1024' \| …`). The spec order behind it was not found, so the ordering rule is UNCONFIRMED | O7 |
| Discriminated `oneOf` of `$ref`s to models (`ContentBlock`) | A union of the model names | AN |
| Inline object variants in a union | Each variant is declared as a namespace member of its parent and referenced as `<Parent>.<Variant>` (`Custom.Text \| Custom.Grammar`) | O7 |
| An array property whose items are inline objects | The item is named for the singular of the property (`classifications` gives `Classification`, `chunks` gives `Classification.Chunk`) | IS |
| An inline array response of inline objects | `type X = Array<X.XItem>`, where `XItem` is a namespace member (`ScanBulkCreateResponse.ScanBulkCreateResponseItem`) | CF |
| `x-stainless-typescript-use-array-suffix` on an array's inline item | The singular plus `Item` (`requests` gives `Request.RequestItem`, beside the sibling `Request.Request`). The spec side comes from a third-party copy of Cloudflare's spec | CF |
| A map of values (`additionalProperties: {$ref: JsonValue}`) | Inline `{ [key: string]: unknown }` | AN |
| An object with properties and `additionalProperties: true` (`InputSchema`) | The properties, then `[k: string]: unknown` | AN |
| An object with properties and `additionalProperties: {type: object}` | The properties, then `[k: string]: unknown` | CF |
| An object with no properties and `additionalProperties: true`, nullable | `unknown \| null` | AN |
| An object with `x-stainless-empty-object: true` and no properties | A named empty interface (`export interface Everyone {}`), in the response model and in its `…Param` form alike | CF |
| `allOf` of a model `$ref` and an inline object | `interface X extends Model { … }` | O7, and the requirements page |
| `allOf` with no model entry | Flattened into one object (requirements page). No `&` intersection was observed | — |
| A deprecated property of a request body (`temperature`, `top_k`, `top_p` of the message params) | The doc comment is a `@deprecated` tag followed by the spec's `x-stainless-deprecation-message`, and the observed comments carry no description beside it. Whether a description is dropped when a property is deprecated is UNCONFIRMED. A deprecated model or method is not seen in the files read, so the tag's form there follows the property's and is UNCONFIRMED | AN |
| A deprecated `anyOf` variant (`Model`, whose `claude-3-haiku-20240307` is `deprecated: true` with a message) | The literal is written like its siblings, with no tag and no comment | AN |
| A model used in requests and responses | Two types, `X` and `XParam` (`TextBlock` and `TextBlockParam`, `EveryoneRule` and `EveryoneRuleParam`). Which key or rule produces the pair is UNCONFIRMED | AN, CF |

### Methods

| Input | TypeScript observed | Source |
|---|---|---|
| Two path parameters | The last one is positional, and the other is read from `params` (`retrieve(version, { skill_id, betas })`) | AN, CF |
| Query parameter beside a JSON body | `const { include, ...body } = params`, sent as `query: { include }, body` | O7 |
| A params field in a params type that mixes locations | The field's doc comment starts with `Path param:`, `Query param:`, `Body param:` or `Header param:`, then the spec's description (`Path param: Unique identifier for the skill.`). All 67 occurrences seen carry a description, so a field with no description is not observed. Read in the published package's declarations, `resources/beta/skills/versions.d.ts` (line 226 for the path field) and its siblings under `resources/` | AN |
| Header parameter, call form (observed 2026-11-06, AN `resources/models.ts:18-53`) | The header is destructured from the params with the query fields, and sent in the request options as `headers`, built by merging a one-key object per header with the caller's own headers, the caller's last so it wins: a value is stringified with `toString()`, an absent one sends nothing, and the key is the wire name as the spec writes it. An array value is therefore comma-joined. A header parameter and an `Accept` share one object, the parameters first (AN `beta/files.ts:87-91`). A required header's form is not observed (UNCONFIRMED: stainlex writes the same form) | AN |
| Header parameter renamed by `x-stainless-param` | The argument takes the new name (`betas` for `anthropic-beta`), and it is spread back into the header | AN |
| A DELETE with a JSON success response that has no schema | `APIPromise<void>`, sending the header `Accept: */*`; `api.md` shows `-> void`. The evidence is two DELETEs checked against a nearby spec; other verbs are UNCONFIRMED | CF |
| `standalone_api: true` on a subresource | The params type keeps the resource's own name (`UniversalCreateParams`) | IS |
| Query string | Anthropic writes a stringifier for primitives only. O7 calls `qs.stringify` with `arrayFormat: 'brackets'` | AN, O7 |

### Client

| Feature | TypeScript observed | Source |
|---|---|---|
| Page classes | One class per pagination scheme, named for the scheme's `name` in PascalCase (`entries_cursor` gives `EntriesCursor`, `ms_teams_pagination` gives `MsTeamsPagination`) | KN |
| Auth headers | One helper per credential, merged in a fixed order (`apiKeyAuth`, then `bearerAuth`). The rule behind the order is UNCONFIRMED | AN |
| Per-endpoint security | Each request carries a `__security` marker naming the schemes it accepts | O7 |
| `custom_casings` | `pascal: v1` names the resource class `v1`. Initialisms are upper-cased (`ILGS`, `QA`, and `IDNumber` from `id_number`) | IS |

### Not observed (UNCONFIRMED)

- The output of `param_model` or `force_params_generation`.
- A typed index signature that a property's type does not satisfy.
- An `apiKey` sent in the query.
- A response whose only status is `default`.
- A whole non-object request body, or `x-stainless-param: false`.
- Whether `custom_casings.snake` changes file names. File names seen are kebab-case or single words.
- How the names of inline union variants are derived from their titles.

### M2a runtime evidence (2026-11-06)

Read from `@anthropic-ai/sdk` 0.85.0 `src/` (the installed package) for the M2a runtime work. The four files cited
(`client.ts`, `core/error.ts`, `core/api-promise.ts`, `internal/detect-platform.ts`) were also compared with the
`sdk-v0.85.0` tag on GitHub and are identical to it. Every path is under `src/`. Line numbers are the true ones in
0.85.0; where a plan quoted a different range it is noted. Behaviour is paraphrased; none of the code is copied. The
plans cite a row as "AN-M2a row *n*".

| Row | Observed behaviour | Location |
|---|---|---|
| 1 | The client is two classes. `BaseAnthropic` holds all behaviour; `Anthropic extends BaseAnthropic` holds only the resource properties (`completions`, `messages`, `models`, `beta`). Modifiers: **public** `withOptions`, `buildURL`, the verb helpers (`get`, `post`, `patch`, `put`, `delete`), `request`, `getAPIList`, `requestAPIList`, `fetchWithTimeout`, `buildRequest`; **protected** `defaultQuery`, `validateHeaders`, `authHeaders` (with `apiKeyAuth` and `bearerAuth`, Anthropic's own credential helpers), `stringifyQuery`, `defaultIdempotencyKey`, `makeStatusError`, `prepareOptions`, `prepareRequest`, and the fields `idempotencyHeader` and `_options`; **private** `getUserAgent`, `makeRequest`, `shouldRetry`, `retryRequest`, `calculateDefaultRetryTimeoutMillis`, `buildHeaders`, and the field `fetch` | `client.ts:352` (base), `:1072` (subclass), `:1073-1076` (resources); members at `:425`, `:449`, `:453`, `:477`, `:498`, `:502`, `:506`, `:510`, `:519`, `:558`, `:566`, `:571-587`, `:603`, `:610`, `:771`, `:784`, `:795`, `:837`, `:860`, `:899`, `:928`, `:955`; fields `:363-366` |
| 2 | `withOptions(options)` builds a new instance of the runtime class (`this.constructor`) from the current `_options`, overlaid with the already-resolved `baseURL`, `maxRetries`, `timeout`, `logger`, `logLevel`, `fetch`, `fetchOptions`, `apiKey` and `authToken`, then the caller's partial options on top. It returns that new client | `client.ts:425-439` |
| 3 | Header merge order in `buildHeaders`, later wins: (1) the idempotency header, if any; (2) one group holding `Accept: application/json`, `User-Agent`, `X-Stainless-Retry-Count`, `X-Stainless-Timeout` (only if a timeout is set), the platform headers, then Anthropic's own two (`anthropic-dangerous-direct-browser-access`, only when `dangerouslyAllowBrowser` is set, and a fixed `anthropic-version`); (3) `authHeaders(options)`; (4) the client's `defaultHeaders`; (5) the body headers; (6) the per-request `options.headers`. `validateHeaders` runs on the merged result. The two Anthropic-only headers must not be copied into a template | `client.ts:955-991` (merge `:972-990`, validate `:991`) |
| 4 | The idempotency key is `stainless-node-retry-` plus a uuid4, from the protected `defaultIdempotencyKey`. It is generated only when the client has an `idempotencyHeader` and the method is not `get`, and only if the call gave no `idempotencyKey`; the key is written back to the options so retries reuse it | `client.ts:506-508` (key), `:966-970` (use) |
| 5 | `X-Stainless-Retry-Count` is the retry count as a string, on every request. `X-Stainless-Timeout` is the timeout truncated to whole seconds (milliseconds divided by 1000, then truncated), sent only when `options.timeout` is truthy | `client.ts:977-978` |
| 6 | `APIError` stores `requestID` as the value of the `request-id` response header (or `null`/`undefined` with no headers) | `core/error.ts:20` (field), `:35` (assignment) |
| 7 | `APIPromise._thenUnwrap(transform)` returns a new `APIPromise` over the same response promise whose parse step applies `transform` and then attaches the request ID to the result. `asResponse()` resolves the raw `Response` without parsing. `withResponse()` resolves `{ data, response, request_id }`, with `request_id` read from the `request-id` header | `core/api-promise.ts:38-42` (`_thenUnwrap`), `:55-57` (`asResponse`), `:71-74` (`withResponse`); a plan quoted 38-73, which stops one line short of the end of `withResponse` |
| 8 | Six platform headers, in this order: `X-Stainless-Lang` (`js`), `X-Stainless-Package-Version`, `X-Stainless-OS`, `X-Stainless-Arch`, `X-Stainless-Runtime` (`node`, `deno`, `edge`, `browser:<name>` or `unknown`), `X-Stainless-Runtime-Version`. They are computed once and cached. (A plan quoted `:53-55`, which is only the first three keys of the type) | `internal/detect-platform.ts:52-58` (type), `:60-115` (per-runtime values), `:194-195` (`getPlatformHeaders`) |
| 9 | The default log level is `warn`. It is set before options are parsed so that a warning about a bad level can itself be logged | `client.ts:404-407` |
| 10 | `ClientOptions` holds, in order: `apiKey`, `authToken` (Anthropic's credentials), `baseURL`, `timeout`, `fetchOptions`, `fetch`, `maxRetries`, `defaultHeaders`, `defaultQuery`, `dangerouslyAllowBrowser`, `logLevel`, `logger`. `defaultHeaders` and `defaultQuery` are therefore both public options, which settles the TypeScript half of the open item in [SDK runtime features](sdk-runtime-features.md). The constructor throws `AnthropicError` when `dangerouslyAllowBrowser` is not true and the environment is browser-like | `client.ts:264-343` (options; `defaultHeaders` `:315`, `defaultQuery` `:323`, `dangerouslyAllowBrowser` `:329`), `:395-399` (guard) |

Related facts the design cites: the `User-Agent` is the class's own name plus `/JS` and the package version
(`client.ts:502-504`, a plan said `:502-503`); `defaultQuery` merges as path query, then default query, then call
query (`client.ts:530-533`).

#### Append, 2026-11-06 (M2a task 22): the request loop

Read from the same `@anthropic-ai/sdk` 0.85.0 `src/` for the client base template. The rows paraphrase what was
read. The runtime reproduces the reference's member shape (names, modifiers and signatures, which the plan pins);
its method bodies are written in stainlex's own idiom (corrected 2026-11-07, task 22 review I1: the first version
of the runtime followed several AN bodies too closely, and was rewritten). Where stainlex keeps its own behaviour
instead, the row says so.

| Row | Observed behaviour | Location |
|---|---|---|
| 11 | `request()` returns a new `APIPromise` over the client and the promise of `makeRequest`; the verb helpers go through a private `methodRequest` that resolves the options and adds the method and path. `prepareOptions` and `prepareRequest` are protected and do nothing unless a subclass overrides them | `client.ts:571-608` (helpers, `methodRequest` `:591`, `request` `:603-608`), `:558` and `:566` (hooks) |
| 12 | `fetchWithTimeout` aborts its attempt's own `AbortController` when the timer fires or when the caller's signal aborts. The caller's listener is added once and never removed, so an abort after the headers arrive also cancels the body read; the timer is cleared once `fetch` settles. The abort callback comes from a separate `_makeAbort`, so it holds only the controller. Stainlex differs after a failed attempt: it removes the caller's listener there, as M1 did, since nothing more is read; AN leaves one per retry until the caller's signal is collected (task 22 review, M9) | `client.ts:795-835` (listener `:809`) |
| 13 | A connection failure with retries left is retried; with none left it is `APIConnectionTimeoutError` when it was an abort or reads as a timeout, else `APIConnectionError` with the failure as its cause. A caller's abort is `APIUserAbortError` and is never retried. Stainlex tells a timeout by its own controller having aborted, or an abort error, and does not apply AN's message-text test | `client.ts:653-696` (`isAbortError` `:663`, retry `:665`) |
| 14 | Before a retry the failed response's body is cancelled. `retryRequest` reads `retry-after-ms`, then `retry-after` as seconds or an HTTP date, and otherwise uses the backoff. AN honours any such delay, and falls through to `retry-after` when `retry-after-ms` is `0`; stainlex keeps F12 contract 4 instead: the delay is honoured only between 0 and 60 seconds, `0` included (N11) | `client.ts:712` (cancel), `:860-897` (`retry-after-ms` `:869`, `retry-after` `:878`, date `:884`) |
| 15 | The backoff is `min(initialRetryDelay · 2ⁿ, maxRetryDelay)` seconds for the n-th retry from 0, times a jitter of `1 − 0.25 · Math.random()`, in milliseconds. The two bounds are local constants in seconds (0.5 and 8.0 in AN), which are the template's value slots | `client.ts:899-912` (bounds `:900-901`, jitter `:909`) |
| 16 | `buildBody` passes a `URLSearchParams` body through unencoded, among other raw kinds; a plain object is JSON-encoded. Stainlex passes `URLSearchParams` through and JSON-encodes everything else in M2a; the other raw kinds are F15 | `client.ts:1002-1045` (`URLSearchParams` `:1023`) |
| 17 | `defaultParseResponse` gives `null` for a 204, nothing for a JSON response whose `content-length` is `0`, the parsed value with its request ID for JSON, and the text otherwise. Stainlex keeps `undefined` for a 204 and for an empty JSON body, as M1 did | `internal/parse.ts:18-75` (204 `:38`, length `:51`) |
| 18 | `addRequestID` defines `_request_id` on a parsed object as a non-enumerable property read from the request-ID header, and leaves arrays and non-objects alone. `APIPromise` parses once, on the first `then`, `catch` or `finally` | `internal/parse.ts:81-90` (`enumerable: false` `:88`); `core/api-promise.ts:76-82` |
| 19 | `static Anthropic = this` and the error-class statics sit in `BaseAnthropic`, so `Anthropic.Anthropic` is `BaseAnthropic`, whose instances have no resources. `index.ts` exports `BaseAnthropic` beside `Anthropic`. Stainlex writes both the same way: `Acme.Acme === BaseAcme`, and `src/index.ts` exports `BaseAcme`. The base `APIPromise` is settled to `null` at construction | `client.ts:1047-1064` (statics in the base), `:352` (base); `index.ts:7`; `core/api-promise.ts:29-34` |
| 20 | `buildURL` overlays the call query on the path's own query through `Object.fromEntries(url.searchParams)`, so a repeated path key keeps only its last value once any call query is given (`?tag=a&tag=b` becomes `tag=b`), and the path query is re-serialized whenever the call query is non-empty, even when every member is `undefined`. Stainlex does the same; before task 22 a path's repeated keys survived a call query | `client.ts:519-541` (merge `:530-533`) |

#### Append, 2026-11-07 (M2a task 24): option docs and fallbacks

Read from the same `@anthropic-ai/sdk` 0.85.0 `src/`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| 21 | An option's doc comment in `ClientOptions` is its prose first, then a blank line, then one line naming the environment variable it defaults to, `Defaults to process.env['<NAME>'].` (`baseURL`). An option with no prose has only that line (`authToken`). Stainlex writes an option's `description` as the prose. The constructor's binding falls back with `??` after `readEnv('<NAME>')` (`apiKey`, `authToken` fall back to `null`), and its `@param` line shows the same chain, `=process.env['<NAME>'] ?? null`. Stainlex puts an option's `default` where AN has `null` (F10 contract 1); AN has no option with a default, so the literal form is stainlex's own | `client.ts:266-276` (docs), `:370-373` (`@param`), `:382-386` (bindings) |

#### Append, 2026-11-07 (M2a task 25): the options a copy starts from

Read from the same `@anthropic-ai/sdk` 0.85.0 `src/`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| 22 | The constructor builds one options object from the caller's other options, the resolved credentials and the resolved base URL (falling back to the default URL), and stores it as the protected `_options` at the end of construction. `withOptions` (row 2) spreads `_options` first, so a copy keeps every option the caller gave. AN carries the resolved `baseURL` unconditionally, since it has no environments. Stainlex stores the caller's other options with the resolved `baseURL` binding, and carries `baseURL` only when it was given rather than taken from an environment, and the override names no environment; otherwise it passes `null` (F10 contract 8) | `client.ts:388-393` (options), `:416` (`_options`), `:425-439` (`withOptions`) |

#### Append, 2026-11-07 (M2a task 26): the default query

Read from the same `@anthropic-ai/sdk` 0.85.0 `src/`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| 23 | The protected `defaultQuery()` only returns the `defaultQuery` option, and `buildURL` reads it on every call. The query is rebuilt from the path's query, then the default query, then the call's, whenever the default query or the path query is non-empty. The option's doc says a request removes a default parameter by setting it to `undefined`, and removes a default header by setting it to `null`. Stainlex fills `defaultQuery()` with the options sent as query parameters, before the option (ruling N6). It rebuilds the query only when the default query or the call's query is non-empty, so a path's own query is kept as written otherwise (row 20) | `client.ts:310-323` (option docs), `:449-451` (`defaultQuery`), `:530-533` (merge) |

### Skip and deprecation on referenced components (2026-11-06, M2a task 9)

Read from `cloudflare/cloudflare-typescript` at `6dbe1fc4` (release v7.3.0) against the pinned Cloudflare
spec, matched by schema name (the two were not proven to be the same spec revision). Behaviour is
paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| CF-T9-1 | A property that `$ref`s an integer component with `x-stainless-skip: true` (`access_app_count-2`) is absent: `CustomPage` and `CustomPageWithoutHTML` have no `app_count` | `src/resources/zero-trust/access/custom-pages.ts` |
| CF-T9-2 | An `allOf` of a `string` entry with `x-stainless-skip: true` and a `$ref` to a timestamp removes the whole property: no `created_at`, `updated_at` or `last_seen_at` on `ServiceToken`; `expires_at`, a plain `$ref` to the timestamp, is kept | `src/resources/zero-trust/access/service-tokens.ts:284-318` |
| CF-T9-3 | A property that `$ref`s a deprecated component carries `@deprecated` with the component's message (`advertised`, `advertised_modified_at`, `on_demand_enabled`, `on_demand_locked`) | `src/resources/addressing/prefixes/prefixes.ts:210-280` |
| CF-T9-4 | A property whose schema is a lone `allOf` entry `$ref`ing a deprecated component carries its message (`is_pending_reconnect`) | `src/resources/zero-trust/tunnels/cloudflared/connections.ts:138-142` |
| CF-T9-5 | A union member naming a deprecated declared model carries no tag; the model's interface does (`Mirage`, `ResponseBuffering`) | `src/resources/page-rules/page-rules.ts:176,182`; `src/resources/zones/settings.ts:762-767, 1073-1077` |
| CF-T9-6 | A `["terraform"]` skip on a property's component, a union variant's component or a request-body schema changes nothing in TypeScript (`targets`, the `actions` variants, the secrets-store create body) | `src/resources/page-rules/page-rules.ts:154-218`; `src/resources/secrets-store/stores/secrets.ts:50-61, 442-472` |

Not observed: a use's own deprecation beside a deprecated component, a `typescript`-naming or `true` skip
on a union variant or a request-body schema, and an `only` list on either side (all UNCONFIRMED).

### The page alias (2026-11-06, M2a task 54)

| # | Observed | Source |
|---|---|---|
| AN-T54-1 | Each resource with a list method declares an alias for its page, `export type <Items>Page = <Scheme><<Item>>`, after its classes, and the list method returns `PagePromise<<Items>Page, <Item>>`. The plural is that of the item model's last word: `ModelInfo` gives `ModelInfosPage`, `MessageBatch` gives `MessageBatchesPage`, and `FileMetadata` stays `FileMetadataPage`. The alias is re-exported in the resource's namespace | `resources/models.ts:42,55` (`ModelInfosPage`); `messages/batches.ts:172` (`MessageBatchesPage`); `beta/files.ts:153` (`FileMetadataPage`) |

The consonant-and-`y` plural (`Policy` gives `PoliciesPage`) and a clash rule are UNCONFIRMED.

### M2b reads (2026-11-07)

Read for the M2b capabilities work (uploads, streaming, WebSockets, webhooks). Four sources:
- **AN**: `@anthropic-ai/sdk` 0.85.0, the installed package (`package.json` says `0.85.0`). Every AN path is under
  `src/`. Line numbers are the true ones in that package; a plan's different range is noted where it occurs.
- **LI**: `lithic-com/lithic-node` at tag `v0.143.0`, fetched 2026-11-07, read only.
- **SW**: the `standardwebhooks` npm package, tarball `dist/index.js` (the package ships no `src/`). Version 1.0.0 is
  the one `lithic-node`'s `yarn.lock` resolves; 1.1.1 is what `^1.0.0` resolves to today. The two were diffed.
- **OA**: `openai/openai-node` at tag `v7.0.0`, fetched 2026-11-07, read only. It is the only public SDK found that
  ships a WebSocket method in generated code.

Behaviour is paraphrased; no code is copied. Plans cite a row as "AN-M2b row *n*", "LI-M2b row *n*" or
"WS-M2b row *n*". A behaviour the reads do not show is marked UNCONFIRMED.

#### AN-M2b: uploads, streaming and binary responses

| Row | Observed behaviour | Location (AN, `src/`) |
|---|---|---|
| AN-M2b 1 | `Uploadable` is the union of `File`, a fetch `Response`, a Node read stream (an async iterable of bytes with a `path`) and a Bun file. `checkFileSupport` throws a plain `Error` when there is no global `File`, adding a Node-before-20 hint. `makeFile` is the one place a `File` is built, and its fallback name is `unknown_file`; it sets **no** media type of its own. `getName` tries `name`, `url`, `filename` and `path` in that order, and optionally keeps only the last path segment. `maybeMultipartFormRequestOptions` switches a request to a form only when the body holds an uploadable value (a `Response`, an async iterable or a named `Blob`, searched through arrays and objects); `multipartFormRequestOptions` always builds the form, with filename stripping on by default. `createForm` first checks that the supplied `fetch` can send the global `FormData` (a `TypeError` if not, cached per `fetch`), then adds every top-level entry **concurrently** (`Promise.all`), so the order of buffered parts follows when each finishes buffering, not the key order (an inference from the code; UNCONFIRMED by a test) | `internal/uploads.ts:37` (`Uploadable`), `:14-26`, `:43-50` (fallback `:49`), `:52-63`, `:72-79`, `:83-89`, `:99-121`, `:123-138`, `:149-158` |
| AN-M2b 2 | `addFormValue` skips `undefined`. It throws a `TypeError` on `null`, whose message tells the caller to pass the string `'null'`. A string, number or boolean becomes a text part through `String()`. A `Response` is buffered with `blob()` into a `File`, taking its type from the response `Content-Type`. An async iterable is buffered into a `File` through a `Response` over `ReadableStreamFrom`, so the whole body is held in memory. A named `Blob` becomes a `File` with its own type. An array adds each entry under `key[]`. A plain object adds each property under `key[name]`, recursively. Any other value is a `TypeError`. A `TODO` says the nested format is not yet configurable, so `key[]` and `key[name]` are fixed in AN: `multipart_settings.array_format` (M2-Q21) is a stainlex ruling, not something AN shows | `internal/uploads.ts:160-204` (null `:167-171`; `TODO` `:173`; `Response` `:176-183`; async iterable `:184-188`; array `:191-192`; object `:193-198`; error `:199-202`) |
| AN-M2b 3 | `toFile(value, name?, options?)` returns a `File`. `ToFileInput` is a file-like, a response-like, any blob part except a string, or an async iterable of blob parts; blob-like, file-like and response-like are duck-typed checks (`size`, `type`, `text`, `slice`, `arrayBuffer`; plus `name` and `lastModified`; or `url` and `blob`). The name defaults to `getName` with path stripping, or the last segment of a response URL's path. A `File` with no name and no options is returned as it came. The type is taken from the first part that carries one when `options.type` is unset. An unreadable value throws a plain `Error` naming its type, constructor and own property names. `core/uploads.ts` re-exports `Uploadable`, `toFile` and `ToFileInput` | `internal/to-file.ts:83-125`, `:68-72`, `:25-32`, `:47-52`, `:62-66`, `:127-159`; `core/uploads.ts:1-2` |
| AN-M2b 4 | Three stream shims: `ReadableStreamFrom` turns an iterable or async iterable into a `ReadableStream` (pull-based, `cancel` calls the iterator's `return`); `ReadableStreamToAsyncIterable` returns a stream that is already async-iterable, else wraps a reader whose `return` cancels it; `CancelReadableStream` cancels a body nobody will read (the client calls it on a retried response). `makeReadableStream` and `getDefaultFetch` give a helpful error when the global is missing | `internal/shims.ts:38-56`, `:64-89`, `:95-107`, `:13-36`; use in `client.ts:712` |
| AN-M2b 5 | `Stream<Item>` is built from `(iterator, controller)` plus an optional third `client` argument, and is async-iterable. `fromSSEResponse(response, controller, client?)` throws an `AnthropicError` ("cannot iterate over a consumed stream, use `.tee()`") on a second iteration. Its handler list is **hard-coded** to this API: the `completion` event and the six message and content-block events are `JSON.parse`d and yielded (a parse failure is logged, then rethrown); `ping` is skipped; `error` throws an `APIError` built from the parsed data; **every other event name is dropped silently**, including an event with no `event:` line. That is the rendered form of this SDK's `on_event` list, and the one observed instance of "no handler matches, skip" (a stainlex default, M2-Q41, still UNCONFIRMED for Stainless's generic rule). An abort error ends iteration without throwing. `break` runs the `finally` block, which aborts the controller unless the stream finished. `fromReadableStream` is the JSONL twin: it skips empty lines and has the same abort-in-`finally`. `tee` splits one iterator into two queues sharing the controller. `toReadableStream` writes each value as `JSON` plus `\n`. `_iterSSEMessages` aborts and throws when the response has no body (with a React Native message). Its SSE decoder keeps only `event` and `data`: **`id` and `retry` are read and dropped**, comment lines are ignored, one leading space of a value is removed, a trailing `\r` is trimmed, `data` lines join with `\n`, and a blank line dispatches only if an event name or data has been seen. F14 contract 1 lists `id` and `retry`; AN parses them as nothing | `core/streaming.ts:23-34` (`Stream`), `:36-101` (SSE; consumed `:45-47`; names `:52`, `:62-69`, `:79`, `:83-87`; abort `:92`; `finally` `:94-97`), `:107-152`, `:162-184`, `:191-215`, `:218-250`, `:256-284`, `:286-339` (`id`/`retry` not handled `:331-335`) |
| AN-M2b 6 | `LineDecoder` is a port of the httpx decoder: it buffers bytes and yields a line at `\n`, `\r` or `\r\n` even when a pair is split across chunks, and `flush` adds a final `\n`. `findDoubleNewlineIndex` returns the index just after the first `\n\n`, `\r\r` or `\r\n\r\n`. `JSONLDecoder` yields `JSON.parse(line)` for **every** line, with **no empty-line skip** (a blank line is a `SyntaxError`) and **no abort in `finally`**, unlike `Stream.fromReadableStream`. `JSONLDecoder.fromResponse(response, controller)` aborts and throws on a response with no body, else wraps the body with `ReadableStreamToAsyncIterable` | `internal/decoders/line.ts:11-75`, `:106-135`; `internal/decoders/jsonl.ts:5-47` (`decoder` `:15-26`, `fromResponse` `:32-46`) |
| AN-M2b 7 | `defaultParseResponse` decides the body in this order. With `options.stream`, it returns `Stream.fromSSEResponse(response, controller)` (or `__streamClass.fromSSEResponse`), without the client argument. A `204` gives `null`. `__binaryResponse` gives the raw `Response`. The media type (before `;`) is JSON when it **contains** `application/json` or ends with `+json` (a substring test, so `application/jsonl` would match it too); a `content-length` of `0` gives `undefined`; otherwise `response.json()` plus the request ID. Everything else is `response.text()` | `internal/parse.ts:18-74` (stream `:24-35`; `204` `:37-40`; binary `:42-44`; JSON `:46-58`; text `:60-61`) |
| AN-M2b 8 | `RequestOptions` carries `stream`, `__binaryResponse` and `__streamClass` (typed as the `Stream` class). The client base sends several body types untouched: typed-array views, `ArrayBuffer`, `DataView`, a string when a `Content-Type` is set, `Blob`, `FormData`, `URLSearchParams` and `ReadableStream`. A non-stream async iterable is wrapped by `ReadableStreamFrom` and streamed; such bodies (and a `ReadableStream`) set `duplex: 'half'`. A form-urlencoded body is serialised with `stringifyQuery`, and anything else uses the JSON encoder. So the base accepts a raw binary request body even though **no AN resource sends one** (the only `Accept: application/binary` and `multipartFormRequestOptions` sites are the files and batches resources). A retry rebuilds the body from the same options; a buffered `FormData` replays, whereas whether a one-shot non-multipart iterable body can be re-sent is UNCONFIRMED | `internal/request-options.ts:48`, `:79-80`, `:86-93`; `client.ts:1002-1041` (`buildBody`; iterable `:1029-1034`; form-urlencoded `:1035-1040`), `:813-819`, `:945-946`, `:860` (`retryRequest`) |
| AN-M2b 9 | `beta.files.download` sends `Accept: application/binary` and `__binaryResponse: true`; `beta.files.upload` builds the form with `multipartFormRequestOptions` over the params minus the beta list, adding the stainless helper header from the `file` value. `messages.batches.results` (JSONL) sends the same `Accept` header and sets **both `stream: true` and `__binaryResponse: true`**, then `_thenUnwrap`s the (lazily built, unread) SSE stream into `JSONLDecoder.fromResponse(props.response, props.controller)`. `_thenUnwrap` passes the parsed value and the response props to the transform. The beta batches `results` repeats the pattern | `resources/beta/files.ts:79-95` (`Accept` `:90`, binary `:94`), `:137`, `:143`; `resources/messages/batches.ts:160-168` (`Accept` `:162`, `stream` `:163`, binary `:164`, unwrap `:166`); `resources/beta/messages/batches.ts:224`; `core/api-promise.ts:38-42` |
| AN-M2b 10 | `messages.create` has three overloads: a non-streaming body returns `APIPromise<Message>`; a streaming body returns `APIPromise<Stream<RawMessageStreamEvent>>`; the base body returns the union. The call passes `stream: body.stream ?? false` as the request option. `MessageCreateParams` is the union of `…NonStreaming` (`stream?: false`) and `…Streaming` (`stream: true`), both extending `MessageCreateParamsBase` (`stream?: boolean`). The non-streaming call also computes a timeout from `max_tokens` when the client has none; whether that is generated or hand-written is UNCONFIRMED | `resources/messages/messages.ts:58-70` (overloads), `:84-88` (timeout), `:102`, `:2662`, `:2664`, `:2806`, `:2941-2948`, `:2950-2957` |

#### LI-M2b: the webhook method (Gate M2-Q25)

| Row | Observed behaviour | Location |
|---|---|---|
| LI-M2b 1 | The `Webhooks` resource has **four synchronous methods**, so the generated form differs from MB-12 and F17's TypeScript line. (a) `unwrap(payload, headers, secret = client.webhookSecret)` verifies, then returns the parsed body typed as a bare `Object`. (b) `parse(body, { headers, secret? })` verifies and returns the typed event union `ParsedWebhookEvent`; `headers` is a `Record<string, string>`; when `headers` is `undefined` it **skips verification** and only parses; an explicit `secret: null` throws a plain `Error`. (c) `parseUnsafe(body)` parses with no verification. (d) `verifySignature(body, headers, secret = client.webhookSecret)` returns nothing. The body is a string only. The per-call key option is named `secret`; whether that name is derived from `webhook_key_opt` is UNCONFIRMED. A missing key throws a **plain `Error`** whose message names the client option and the `LITHIC_WEBHOOK_SECRET` variable. A missing header throws a **plain `Error`** (`Could not find <header> header`) from `getRequiredHeader` **before** the library runs. A bad signature or timestamp raises the library's `WebhookVerificationError`. Which of `unwrap` and `parse` is the config-declared `webhook_unwrap` method is UNCONFIRMED (customer-chosen names, F17) | `src/resources/webhooks.ts:27-88` (`unwrap` `:31-38`, `parse` `:43-53`, `parseUnsafe` `:59-61`, `verifySignature` `:68-87`; key error `:74-78`; `Webhook` built with no options `:79`); `src/internal/headers.ts:99-105` |
| LI-M2b 2 | The key option is the client option `webhookSecret` (type `string \| null`), read from `LITHIC_WEBHOOK_SECRET` and defaulting to `null`; `webhooks` is a plain resource on the client. `package.json` depends on `standardwebhooks` `^1.0.0` (a runtime dependency); `yarn.lock` resolves it to 1.0.0 | `src/client.ts:409-411`, `:496`, `:514`, `:527`, `:580`; `package.json:30`; `yarn.lock:3042-3045` |
| LI-M2b 3 | `standardwebhooks` 1.0.0 (`dist/index.js`, S29's behaviour). **Construction:** an empty secret throws a plain `Error`; with `{ format: 'raw' }` the key is the bytes of the string (its character codes, not UTF-8) or the given `Uint8Array`; otherwise the secret must be a string, a leading `whsec_` is removed and the rest is base64-decoded. **`verify(payload, headers)`:** header names are lower-cased; a missing `webhook-id`, `webhook-signature` or `webhook-timestamp` raises `WebhookVerificationError` ("Missing required headers"); the timestamp is parsed as integer seconds (not a number: "Invalid Signature Headers"); more than **300 s** in the past is "too old", more than 300 s ahead is "too new" (so exactly 300 s passes, 301 s fails), judged against `Date.now()`; the signed text is `<id>.<unix seconds>.<payload>`, HMAC-SHA256 with the key, base64, prefixed `v1,`; the header is split on spaces, each entry on `,`, non-`v1` entries are skipped, and the **first `v1` entry that matches** (constant-time compare) accepts; none matching raises `WebhookVerificationError` ("No matching signature found"); success returns the parsed JSON. A `Buffer` payload is converted to a string; other non-strings throw a plain `Error`. `WebhookVerificationError` extends an internal `Error` subclass. **1.1.1 vs 1.0.0:** the verification rules are the same; 1.1.1 moves the empty-key check to after decoding, adds a `verify` option to skip JSON parsing and returns `undefined` for an empty payload. Lithic does not use `{ format: 'raw' }`, so how Stainless renders `encoding: utf-8` is UNCONFIRMED | `standardwebhooks@1.0.0` `dist/index.js:7` (tolerance), `:16-22` (error class), `:25-46`, `:47-73`, `:74-88`, `:89-102`, `:105` (prefix); 1.1.1 differences at `:25-45`, `:47-80` |

#### WS-M2b: the WebSocket surface (M2-Q24, D38 archive research)

Basis for treating a file as Stainless output: its first line is the "File generated from our OpenAPI spec by
Stainless" header. `ws-base.ts`, `ws.ts` and `internal-base.ts` under `src/resources/beta/responses/` carry it.
`src/internal/ws*.ts` (the queue, the close-code table and the socket adapters) have no header in either SDK, so
they are read as the shared runtime those files import, not as proof of what a generator emits. `src/realtime/*`
(`OpenAIRealtimeWS`, `OpenAIRealtimeWebSocket`) has no header and sits outside `resources/`; it is treated as custom
code and kept out of the naming evidence.

| Row | Observed behaviour | Location (OA, `src/`) |
|---|---|---|
| WS-M2b 1 | The Stainless WebSockets guide (S7, already in raw 05) says: reconnect only when the user supplies a reconnecting handler; retry count, initial delay and maximum delay are configurable; automatic reconnect on 1001, 1005, 1006, 1011, 1012, 1013, 1015; sends during reconnect are queued in memory with a 1 MB default; a browser class only for unauthenticated, query or `Sec-WebSocket-Protocol` auth. **It records no default for the three reconnect options.** Not re-fetched | [raw 05](../99-method/raw/05-spec-runtime-research.md) (S7, summary at "WebSocket method") |
| WS-M2b 2 | **Classes and entry points.** One Node class per resource: `ResponsesWS`, in `resources/beta/responses/ws.ts`, extends the generic `ResponsesWSBase<TSocket>` (`ws-base.ts`) and is built as `new ResponsesWS(client, options?)`, which connects at once. It imports the `ws` package as a namespace and throws a plain `Error` naming the package when it cannot be loaded. Its options extend `ws`'s client options with the base options (`reconnect`, `maxQueueSize`). Only the option **types** are re-exported from the resource's `index.ts`; the class is not reachable from the root. Errors are a `WebSocketError` subclass of the SDK error root. **No browser class is observed** for the responses socket (no `websocket.ts` under `resources/beta/responses/` at the tag); a browser adapter exists only as an internal file. That fits F14 contract 4, since this API uses header auth, so it is not a contradiction | `resources/beta/responses/ws.ts:1-38` (`:10`, `:12`, `:15-26`), `ws-base.ts:63-98`, `internal-base.ts:24-35`, `index.ts:168-169`; `internal/ws-adapter-browser.ts` |
| WS-M2b 3 | **Surface.** `send(event)` and `sendRaw(data)` queue while connecting or reconnecting, report a closed socket through an error event, and otherwise write at once; `close({ code, reason }?)` defaults to code 1000 and marks the close intentional; `on` comes from an event emitter; `stream()` and `[Symbol.asyncIterator]` yield tagged items (message, raw, error, close, reconnecting, reconnected). The iterator is built on `.on` listeners and **no guard against using both was found** (every `throw` in `ws-base.ts` is the "failed to initialize socket" error), so F14 contract 2's "never both" is not observed here and stays a stainlex rule from S7 (UNCONFIRMED in generated code) | `ws-base.ts:108-127`, `:129-148`, `:151-162`, `:193-340` (listeners `:271-278`), `:109`, `:131`, `:153`, `:195` |
| WS-M2b 4 | **Reconnect.** Reconnect needs a non-null `reconnect` option, `maxRetries` other than 0, an `onReconnecting` function **and** a recoverable close code. The handler gets `{ attempt (1-based), maxAttempts, delay, closeCode, parameters }` and may return `{ parameters }` (a new query) or `{ abort: true }`, or nothing. **Only the query parameters can be overridden; a header override is not observed**, which narrows F14 contract 3's "query and headers". **Defaults, observed in this generated file: `maxRetries` 5, `initialDelay` 500 ms, `maxDelay` 8000 ms.** Delay is `min(initialDelay x 2^(attempt-1), maxDelay)` times a jitter drawn uniformly from 0.75 to 1.0 (`0.75 + random x 0.25`), rounded. AN's own retry jitter is `1 - random x 0.25` (`client.ts:909`): the same band, the endpoints written the other way round. Stainless's docs state none of these defaults (WS-M2b 1) | `resources/beta/responses/ws-base.ts:20-44` (options, doc defaults), `:402-409` (gate), `:420-422` (defaults), `:441-444` (backoff, jitter), `:454-470` (handler); `internal/ws.ts:3-34`; AN `client.ts:908-911` |
| WS-M2b 5 | **Close codes.** Recoverable: 1001, 1005, 1006, 1011, 1012, 1013, 1015. Not recoverable: 1000, 1002, 1003, 1007, 1008, 1009, 1010 and every other code. Identical to F14 contract 3 | `internal/ws.ts:160-193` |
| WS-M2b 6 | **Send queue.** `SendQueue` holds serialised messages up to a byte limit, **default 1,048,576 bytes** (option `maxQueueSize`, documented as 1 MB). A message is refused only when it would exceed the limit **and** the queue is not empty, so one oversized message is accepted into an empty queue. **Overflow does not throw:** the message is discarded and the socket reports an error event carrying a `WebSocketError`; with **no `error` listener** the error becomes an unhandled promise rejection instead. The queue is flushed when the socket opens. This replaces MB-8's "overflow throws `<Client>Error`" | `internal/ws.ts:85-123` (limit `:90`, rule `:101`, `:116`); `resources/beta/responses/ws-base.ts:54-60`, `:111-117`, `:384-386`; `internal-base.ts:74-98` (no-listener branch `:83-91`) |
| WS-M2b 7 | **Dependencies.** `ws` is an optional peer dependency (`^8.18.0`, marked optional in `peerDependenciesMeta`) and a dev dependency (`^8.18.0`); `@types/ws` is a dev dependency (`^8.5.13`). The npm registry's current releases on 2026-11-07 are `ws` 8.22.1 and `@types/ws` 8.18.2 (dist-tag `latest`), so both ranges still resolve. Stainless's `require_websocket_dependencies` effect is in the [config reference](config-reference-readme-openapi-settings.md) (MB-6) | `package.json:43`, `:67`, `:90-94`, `:97-109` (OA tag `v7.0.0`) |
| WS-M2b 8 | **Connection details task 76 follows (read 2026-11-07, paraphrased).** (1) The handshake URL is the client's `buildURL` for the endpoint path and query, with `http:` (or `ws:`) mapped to `ws:` and anything else to `wss:`; the Node class sends header auth it builds itself. (2) A permanent close drains the send queue and hands the never-sent messages to the `close` event (and the iterator's close item) alongside the code and reason. (3) When a flush of the queue throws, the message it failed on and every later one go back to the front of the queue and the error is reported. (4) A close from a socket that has already been replaced is ignored, so a late close cannot start a second reconnect loop. (5) Socket errors are not reported while a reconnect is in progress; a reconnect that runs out of attempts reports one error naming the attempt count and last close code, then closes with that code. (6) An `onReconnecting` handler that throws is reported as an error and closes the connection for good with the triggering code; `{ abort: true }` closes with that code too. (7) An error with no `error` listener carries a hint to add one and becomes an unhandled rejection. (8) Binary or non-JSON frames go to a `raw` event and `sendRaw` writes unserialised data; a server event whose type is `error` is routed to the `error` event. **Stainlex does not carry (8) over yet**: a binary or non-JSON frame is an `error` event, and there is no `sendRaw`, `raw`, `off` or `once` (task 76). **Stainlex choice, UNCONFIRMED:** the connection opens asynchronously from the client's public `buildRequest`, so the handshake carries the client's request headers (credentials and `Accept`; this runtime has no default headers yet) and, once that slot lands, its query auth, and a failure before any socket exists closes with 1006. **Appended 2026-11-07 (task 76 fix round 1):** (9) at the top of each attempt OA re-checks the close code the last attempt failed with; a code outside the seven reconnect codes stops the loop, reports an error naming the code, and closes for good with that code. Stainlex follows this. (10) A `reconnecting` listener that throws is reported as an error and the reconnect goes on; a connection closed from inside the handler or a listener announces no further attempt. Stainlex follows both. Seven short error and close strings are kept verbatim from OA as functional phrases: `send queue is full, message discarded`, `cannot send on a closed WebSocket`, `could not send data`, `could not close the connection`, `could not send queued data`, `reconnect aborted by handler`, `reconnect failed after N attempts` | `internal-base.ts:103-108` (URL), `:74-98` (no-listener hint); `ws-base.ts:345-399` (socket wiring; raw frames `:350-364`, server `error` events `:369-370`, error suppression `:380`, stale close `:391`), `:454-468` (handler throws or aborts), `:545-553` (retries exhausted), `:595-607` (permanent close, `drain`); `internal/ws.ts:124-158` (flush re-queue, drain); `ws-base.ts:424-439` (code re-check per attempt), `:474-483` (listener throw, re-check after it) |

**Effect on MB-8 (2026-11-07).** Observed, so no longer UNCONFIRMED for TypeScript: the close-code list, the 1 MB
queue, `maxRetries` 5, `initialDelay` 0.5 s, `maxDelay` 8 s, and the 0.75 to 1.0 jitter band (so "F12's jitter" is
the same band). **Changed:** (1) queue overflow discards the message and emits an `error` event (unhandled when
unheard), it does not throw; (2) the reconnect handler is `onReconnecting` inside a `reconnect` options object, and it
may override the query parameters or abort, not headers; (3) a single message larger than the limit enters an empty
queue. **Unchanged, UNCONFIRMED in generated code:** the Node and browser class names and files beyond `ws.ts`
(`ResponsesWS` fits `<Resource>WS`), and "never both". Tasks 75 to 78 follow this note.

**Appended 2026-11-07 (task 77 fix round 1): where the generated classes differ from WS-M2b 2.** All three are
stainlex choices, UNCONFIRMED against Stainless:
1. **Loading `ws`.** OA throws a plain `Error` naming the `ws` package when it cannot be loaded. Stainlex's `ws.ts`
   imports `ws` statically (`import * as WS from 'ws'`), so a missing package gives Node's own `MODULE_NOT_FOUND`.
2. **Options.** OA's options extend `ws`'s own client options (agent, headers and so on). Stainlex's classes take
   the runtime's `WebSocketConnectionOptions<Query>` alone: the query, `reconnect` and `maxQueueSize`.
3. **Re-exports.** OA's resource index re-exports only the classes' option types. Stainlex re-exports the event union
   and query types (`<Resource>ClientEvent`, `<Resource>ServerEvent`, `<Resource><Method>Params`) and no option type.
   These are type-only exports, so the root import still never loads `ws`.

#### M2b writer pins (2026-11-07, M2b task 69)

| Row | What is pinned | Source |
|---|---|---|
| AN-M2b 11 | The root index re-exports `type Uploadable` and `toFile` from `core/uploads` | AN `src/index.ts:5`, read in the installed package |
| AN-M2b 12 | A generated test sends a file as `await toFile(Buffer.from('# my file contents'), 'README.md')` | M2b plan, task 69, which names it as AN's test form. AN's `tests/` is not in the installed package and was not fetched (no network in task 69), so the row is UNCONFIRMED until read at tag `sdk-v0.85.0` |

**Appended 2026-11-07 (M2b task 80): how the generated webhook methods use LI-M2b.** Each config `webhook_unwrap`
method writes one method. A verified one takes `(body, { headers, secret })` like lithic's `parse`, with `secret`
defaulting to the key's client option (F17 M2b amendment, items 1 and 4). Unlike lithic, `headers` is required and a
call without it throws, so verification is never skipped (OD-34; the F17 task 80 note). A missing key throws a plain `Error` naming the option and its environment variable (item 3). An
unverified one takes `(body)` like `parseUnsafe`. The SDK declares `standardwebhooks` in `dependencies` at lithic's
`^1.0.0` (LI-M2b 2), only when it writes a verified method. These are stainlex choices, UNCONFIRMED against Stainless:
1. **No sibling members (OD-33).** Lithic's positional `unwrap` (untyped) and `verifySignature` are not written beside the
   declared method. They are not config methods, and one resource may hold verified methods with different keys.
2. **Missing header.** `verify(body, headers)` reads the headers itself, so a missing header is the library's
   `WebhookVerificationError`, not lithic's own plain `Could not find <header> header` error.
3. **`encoding: utf-8`.** The key is passed as its UTF-8 bytes, `new Webhook(new TextEncoder().encode(secret), { format: 'raw' })`,
   because the library reads a string raw key as UTF-16 code units cut to bytes, which breaks a non-ASCII key (task 80
   review I1). Lithic never uses `format: 'raw'`.
4. **The event type name** is `<Resource><Method>Event` (`WebhooksUnwrapEvent`), in the websocket types' family;
   lithic's is `ParsedWebhookEvent`.

#### Append, 2026-11-07 (M2a protocol task 44): form bodies

Read from the same `@anthropic-ai/sdk` 0.85.0 `src/`. Paraphrased.

| Row | Observed behaviour | Location |
|---|---|---|
| 24 | The private `buildBody` sends a `FormData` body and a `URLSearchParams` body as they are, with no body headers of their own, so `fetch` sets the multipart or form content type. A plain object body whose call headers give `content-type: application/x-www-form-urlencoded` is encoded with the client's `stringifyQuery` and sent with that content type; any other object is JSON. Stainlex's runtime passes `URLSearchParams` through (row 16), which the OAuth2 token request uses; the `FormData` and form-object branches are F15 | `client.ts:1002-1045` (`FormData` `:1021`, `URLSearchParams` `:1023`, form object `:1034-1041`) |
### M2c evidence (2026-11-07)

Read for the M2c TypeScript target (M2c task 100, D75), with no network. Two sources were available:
- **AN**: `@anthropic-ai/sdk` 0.85.0, the installed package (`package.json` says `0.85.0`). The npm package ships
  `src/` and the built files. It does **not** ship `tests/`, `scripts/`, `tsc-multi.json`, `tsconfig.build.json`,
  `tsconfig.dist-src.json`, `tsconfig.deno.json` or a workflow (its `.github/` holds only `logo.svg`), and its
  `package.json` has no `devDependencies`.
- **CS**: the `cloudflare/api-schemas` spec at `37e7a4ae`, cached by `pnpm benchmark:fetch` and checked against
  the SHA-256 pinned in `test/benchmark/benchmark-reference.json`. It is the nearby spec, not CF's own.
  **No `cloudflare-typescript` source is in the workspace**, so CF's TypeScript forms are not observed here.

Behaviour is paraphrased; no code is copied. Plans cite a row as "AN-M2c row *n*" or "CF-M2c row *n*". Where only
the task 100 brief states a fact, the Location cell names the brief as the claimant, and the row is UNCONFIRMED
until the named read is made, as with AN-M2b 12. Read at tag `sdk-v0.85.0` means task 101's pinned fetch; read at CF
means `cloudflare-typescript@6dbe1fc4`.

#### AN-M2c: tests, build and request forms

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M2c 1 | **UNCONFIRMED.** The brief says `tests/` holds the client-core files `index.test.ts`, `buildHeaders.test.ts`, `stringifyQuery.test.ts`, `responses.test.ts`, `base64.test.ts`, `path.test.ts`, `form.test.ts`, `uploads.test.ts`, `streaming.test.ts` and `internal/decoders/line.test.ts`, beside `api-resources/` and `lib/`. Confirmed by listing `tests/` at tag `sdk-v0.85.0` | task 100 brief; not in the installed package |
| AN-M2c 2 | **UNCONFIRMED.** The brief says `index.test.ts` covers construction, reading the environment, default headers and default query, `withOptions`, retries through an injected `fetch`, and timeouts. Confirmed by reading that file at the tag | task 100 brief |
| AN-M2c 3 | **UNCONFIRMED.** The brief says each `api-resources` test checks a call through `asResponse` and `withResponse`, and passes the request option `{ path: '/_stainless_unknown_path' }` expecting `NotFoundError`. AN-M2b 12 (the `toFile` form) is still open for the same reason | task 100 brief |
| AN-M2c 4 | **Partly observed.** The brief says `tests/lib/mock-fetch.ts` imports `<pkg>/internal/builtin-types` (UNCONFIRMED). Observed: the package ships `internal/builtin-types` as `.js`, `.mjs`, `.d.ts` and `.d.mts`, and `src/internal/builtin-types.ts` carries the generated-by header and declares the `Fetch` type. **But the `exports` map has no `./internal/*` key** (AN-M2c 6), so that subpath does not resolve through the published package under `exports`-aware resolution; in the repo it presumably resolves through tsconfig paths (`tsn` registers `tsconfig-paths`), which is UNCONFIRMED | `internal/builtin-types.*`; `src/internal/builtin-types.ts:1-3`; `package.json:52-231` |
| AN-M2c 5 | **Partly observed.** The published `package.json` `scripts` are: `test` runs `./scripts/test`, `build` runs `./scripts/build-all` (not `./scripts/build`), `format` and `fix` run `./scripts/format`, `lint` runs `./scripts/lint`, and `tsn` is `ts-node` with `tsconfig-paths`. `packageManager` is `yarn@1.22.22`. The `scripts/` contents (`bootstrap`, `build`, `mock`, `utils/*`), `tsc-multi.json` (a `.js` CommonJS and a `.mjs` ESNext target), the three tsconfigs, `.github/workflows/ci.yml`, and `tsc-multi` being fetched from a Stainless GitHub release (TS-5's reason) are the brief's, UNCONFIRMED; confirmed by reading them at the tag. Raw 06 records that `tsc-multi.json` and `tsconfig.deno.json` exist in the TypeScript layout (from lithic-node and the docs, not AN) | `package.json:11`, `:19-26`; [raw 06](../99-method/raw/06-spec-targets-workflow-research.md) §2 |
| AN-M2c 6 | **Observed: the `exports` map, 52 keys.** `.` holds a nested `require` condition (`types` `./index.d.ts`, `default` `./index.js`) and then top-level `types` `./index.d.mts` and `default` `./index.mjs`; **there is no `import` key on `.`**, unlike the brief. Each top-level module (`api-promise`, `client`, `error`, `index`, `pagination`, `resource`, `resources`, `streaming`, `uploads`, `version`) has three keys: the bare name with `import` (`.mjs`) and `require` (`.js`), and `<name>.js` and `<name>.mjs` each with `default`. Each directory (`.github`, `_vendor`, `core`, `helpers`, `lib`, `resources`, `tools`) has three wildcard keys: `./<dir>/*` with `import` and `require`, and `./<dir>/*.js` and `./<dir>/*.mjs` with `default`. `internal` and `src` get none. Count: 1 + 10 x 3 + 7 x 3 = 52. `.github` is exported because it is a published directory | `package.json:52-231` |
| AN-M2c 7 | **Observed: the dual output on disk.** `type` is `commonjs`, `main` `./index.js`, `types` `./index.d.ts`. Every module ships as `.js`, `.mjs`, `.d.ts` and `.d.mts`, each with a source map. `src/` is published with its own `tsconfig.json` (target ES2015, lib DOM, DOM.Iterable and ES2018, `moduleResolution` node), whose comment says it exists so editors following declaration maps into `src` show no errors. How the two outputs are built is not observable from the package | `package.json:6-8`; package root; `src/tsconfig.json` |
| AN-M2c 8 | **Observed: `TextBlock` and `TextBlockParam`.** The response form requires `citations` (an array of `TextCitation` or `null`), `text` and `type`. The request form keeps `text` and `type` required, makes `citations` optional and types it with `TextCitationParam`, and adds the request-only `cache_control` (optional, nullable). `TextCitationParam` is a union of the `…Param` citation types. AN's pairs come from separate spec components, so they show the form, not the rule (TS-2) | `src/resources/messages/messages.ts:1378-1404`, `:1406`, `:1413` |
| AN-M2c 9 | **Observed: `ToolUseBlock` and `ToolUseBlockParam`.** The response form requires `id`, `caller`, `input`, `name` and `type`. The request form keeps `id`, `input`, `name` and `type`, adds optional nullable `cache_control`, and makes `caller` optional. `caller` refers to the **same** caller types on both sides (`DirectCaller`, `ServerToolCaller`, `ServerToolCaller20260120`), so a request form names a `…Param` type only where one exists (row 8), not everywhere | `src/resources/messages/messages.ts:2067-2100`, `:751`, `:1297` |
| AN-M2c 10 | **Observed: params-field description prefixes.** A field of a mixed-location params type starts its doc with its location and a colon: `Path param:`, `Query param:`, `Body param:` or `Header param:`, then the field's description. Every such field in AN has a description, so the bare prefix for a field without one (CF-M2c 7) is not observed in AN | `src/resources/beta/skills/versions.ts:329`, `src/resources/beta/skills/skills.ts:335`, `src/resources/beta/files.ts:212`, `:240` |

#### CF-M2c: whole bodies, duplicate fields and `Param` forms

| Row | Observed behaviour | Location |
|---|---|---|
| CF-M2c 1 | **Spec observed, TypeScript UNCONFIRMED.** `PUT /accounts/{account_id}/devices/policy/{policy_id}/exclude` takes a whole `array` body beside the required path parameters `policy_id` and `account_id`. The brief says CF writes a params field `body`, destructures it with the path field and sends it as the body; confirmed by reading `src/resources/zero-trust/devices/policies/custom/excludes.ts` at CF | CS `paths` entry, operation `devices-set-split-tunnel-exclude-list-for-a-device-settings-policy`; task 100 brief |
| CF-M2c 2 | **Spec differs from the brief.** `POST /accounts/{account_id}/access/apps` takes `access_app_request`, which is an **`anyOf` of 14 variants** in the nearby spec, not a `oneOf`. The brief's form (a union of `<Params>.<Variant>` interfaces, each repeating the path fields) is UNCONFIRMED; confirmed by reading `…/access/applications/applications.ts` at CF. So this is a candidate `anyOf` whole body beside params | CS operation `access-applications-add-an-application`; task 100 brief |
| CF-M2c 3 | **Spec observed: a `oneOf` whole body.** `POST /accounts/{account_id}/abuse-reports/{report_id}/mitigations/appeal` takes a `oneOf` body beside two path parameters. Recon B names this method as one of the 66 `body`-local collisions. CF's TypeScript form is UNCONFIRMED | CS operation `RequestReview`; `.superpowers/sdd/m2-recon-b.md` B16 |
| CF-M2c 4 | **Spec candidates for `allOf` and `object`, TypeScript UNCONFIRMED.** `PUT /accounts/{account_id}` takes `iam_components-schemas-account`, an `allOf` of one object reference, beside `account_id`. `PATCH /accounts/{account_id}/builds/triggers/{trigger_uuid}/environment_variables` takes `builds_EnvironmentVariablesRequest`, an `object` with only `additionalProperties`, beside two path parameters. Whether either is in the 66 is UNCONFIRMED, as is the 66's split (23 array, 19 `oneOf`, 14 `anyOf`, 7 `allOf`, 3 `object`), which only the brief states. A raw count over the spec is not comparable, because it does not flatten `allOf` around property objects | CS operations `accounts-update-account`, `upsertEnvironmentVariables`; task 100 brief |
| CF-M2c 5 | **Spec observed: duplicate names.** `POST /accounts/{account_id}/access/organizations/revoke_user` has a query parameter `devices` and a body property `devices` (body requires `email`). A second instance: `POST /accounts/{account_id}/brand-protection/queries` repeats `scan` and `tag` in query and body. The brief's TypeScript names (`query_devices`, `body_devices`), the query sent as `{ devices: query_devices }` and the body spread unrenamed are UNCONFIRMED; confirmed by reading `…/zero-trust/organizations/organizations.ts` at CF | CS operations `zero-trust-organization-revoke-all-access-tokens-for-a-user`, `postAccountsAccountIdBrandProtectionQueries`; task 100 brief |
| CF-M2c 6 | **Partly observed: `XParam` from one schema.** Raw 09 records CF writing `EveryoneRule` and `EveryoneRuleParam` from one schema (and AN's separate-component pair). The brief's further names `ApplicationTypeParam`, `SplitTunnelExcludeParam` and `AllowedIdPsParam` are UNCONFIRMED until read at CF | [raw 09](../99-method/raw/09-m1b-research.md) §10; task 100 brief |
| CF-M2c 7 | **UNCONFIRMED.** The brief says a params field with no description gets the bare prefix `Path param` or `Body param`, with no colon (`excludes.ts:76-84`). AN shows only the described form (AN-M2c 10) | task 100 brief |
| CF-M2c 8 | **Spec observed, form UNCONFIRMED: `tag_category`.** The spec has four `dlp/data_tag_categories` paths and two `dlp/data_tag_category_templates` paths; the two template reads return an `allOf` of a common response envelope and an object holding `result`, and the category update body reaches `dlp_DataTagCategoryTagUpdate`, an `allOf` of a reference and an object adding `id` (a shape, not shown to be the cause). Which schema raises `indexSignatureConflict` for the 6 pruned methods, and how CF writes it, are UNCONFIRMED (no CF source), so task 113 takes its re-own path | CS `paths` under `/accounts/{account_id}/dlp/`; `.superpowers/sdd/m2-recon-b.md` row 10 |
| CF-M2c 9 | **Searched, not found: a TypeScript `x-stainless-naming` category.** The spec holds two `x-stainless-naming` values, one with a `go` `property_name` and one with a `python` `name`; neither has a `typescript` or `node` key. Raw 09 §4 found none in the docs' examples either. So a category other than `type_name` stays UNCONFIRMED for TypeScript (TS-10 re-owns it to F7 phase 2) | CS `stream_webhook_response_single`, `tunnel_originRequest`; [raw 09](../99-method/raw/09-m1b-research.md) §4 |
| CF-M2c 10 | **Searched, not found: a union whose every variant is skipped for TypeScript.** The spec's 69 `x-stainless-skip` values are `["terraform"]` (62) and `true` (7); no `oneOf` or `anyOf` has all its variants skipped. `emptyUnion` (TS-10) rests on no observed instance | CS, whole document |

**Searched, not found: lithic-node v0.143.0's `CONTRIBUTING.md` and `SECURITY.md` section headings (task 131).**
Raw 02 and raw 06 list both files in the repo root but record no headings, and no copy of the repo is in the
workspace. UNCONFIRMED; confirmed by reading both files at tag `v0.143.0`.

### M2c evidence from the pinned fetch (2026-11-07, task 101)

Read for M2c task 101 under OD-45. The sanctioned `pnpm parity:fetch` ran once, on 2026-11-07. It listed each commit's tree
through `api.github.com` and read content only from `raw.githubusercontent.com` at the full commit SHA. It checked every file
against the listing's git blob hash and pinned its SHA-256 in `test/parity/anthropic-0.85.0/reference.json` (`tests`) and
`test/parity/cloudflare-typescript/reference.json`. The files sit in the git-ignored `test/parity/.cache/`, are never
committed and were only read. Two sources:
- **AN at tag `sdk-v0.85.0`** (commit `43686025cc44432f41a957a7738484a9c492d5e1`): 68 files. They are everything under `tests/`
  and `scripts/`, the four root `tsconfig*.json`, `tsc-multi.json` and `.github/workflows/ci.yml`.
- **CF at `6dbe1fc45b41f102e5edcd3630d6fd3e803552ce`**: 89 files under `src/resources/` and `tests/api-resources/`. They cover
  the device-policy, access-application and organization resources under `zero-trust/`, plus `abuse-reports/`,
  `accounts/accounts`, `brand-protection/` and the `zero-trust/dlp` tag-category files. The listing (3,810 entries, not
  truncated) has **no builds-trigger environment-variables resource** at this commit, so CF-M2c 4's `object` body has no CF form.

Paraphrased; nothing beyond identifiers is copied. Cited by file and symbol or test name, never by line number.

#### AN-M2c rows 1 to 5, observed at the tag

| Row | Observed behaviour | Location |
|---|---|---|
| AN-M2c 1 | **Observed.** `tests/` holds every client-core file the brief names, `internal/decoders/line.test.ts` included. It also holds `api-resources/` and `lib/`, and three directories the brief does not name: `helpers/`, `resources/` and `utils/`. `api-resources/` holds **12 files**: 10 resource tests (`completions`, `models`, `messages/messages`, `messages/batches`, `beta/files`, `beta/models`, `beta/messages/messages`, `beta/messages/batches`, `beta/skills/skills`, `beta/skills/versions`) and the two hand-written-helper tests `MessageStream.test.ts` and `BetaMessageStream.test.ts`. So TS-1's two exclusions really are under `api-resources/`, beside the generated tests | AN `tests/` listing |
| AN-M2c 2 | **Observed.** `index.test.ts` has 44 tests in four groups. `instantiate client` covers default headers (used, kept on `undefined`, removed with `null`), logging levels and the log-level environment variable, default query, custom and global `fetch`, a custom signal, method normalisation, the base URL (trailing slash, option, environment variable, blank variable, request option), `maxRetries`, `withOptions`, and arguments from the environment. `request building` covers custom headers. `default encoder` covers JSON and stream bodies. `retries` covers timeouts, the retry-count header (sent, omitted, overwritten), `retry-after` and `retry-after-ms`, and the error type of an HTTP error | AN `tests/index.test.ts`, its `describe` and `test` names |
| AN-M2c 3 | **Observed.** Each generated test in `api-resources/` builds a client with a placeholder API key and the base URL from `TEST_API_BASE_URL`, falling back to `http://127.0.0.1:4010`. It checks a call through `asResponse()`, the awaited value and `withResponse()`. A second test per method, named `<method>: request options and params are passed correctly`, passes every parameter with the request option `{ path: '/_stainless_unknown_path' }` and expects `Anthropic.NotFoundError`. `models.test.ts` repeats the `retrieve` variant twice. **AN-M2b 12 differs from the M2b plan:** `beta/files.test.ts` builds the file with `toFile`, imported from the package root, from a Buffer of the text "Example data" named `README.md` | AN `tests/api-resources/models.test.ts`, `beta/files.test.ts` |
| AN-M2c 4 | **Observed.** `tests/lib/mock-fetch.ts` imports node's `stream` and type-imports `Fetch`, `RequestInfo`, `RequestInit` and `Response` from `@anthropic-ai/sdk/internal/builtin-types`. It is imported by `messages/batches.test.ts`, `beta/messages/batches.test.ts` and the two stream tests. That subpath **resolves through the root `tsconfig.json` `paths`**: `@anthropic-ai/sdk/*` maps to `./src/*` and `@anthropic-ai/sdk` to `./src/index.ts`. It does not go through the `exports` map. `tsconfig.json` includes `src`, `tests` and `examples` and uses `module` `commonjs`, `moduleResolution` `node`, target `es2020`, `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`, `noPropertyAccessFromIndexSignature` and `noEmit` | AN `tests/lib/mock-fetch.ts`, `tsconfig.json` |
| AN-M2c 5 | **Observed.** `scripts/` holds `bootstrap`, `build`, `build-all`, `detect-breaking-changes`, `fast-format`, `format`, `lint`, `mock`, `publish-packages.ts`, `test` and `utils/` (`attw-report.cjs`, `check-is-in-git-install.sh`, `check-version.cjs`, `fix-index-exports.cjs`, `git-swap.sh`, `make-dist-package-json.cjs`, `postprocess-files.cjs`, `upload-artifact.sh`). `build-all` runs `build` and then builds each `packages/*`. `build` copies `src` into `dist/src`, writes `dist/package.json` and runs `tsc-multi`. It then patches the CommonJS index, copies `tsconfig.dist-src.json` in as `dist/src/tsconfig.json`, post-processes the files, and checks that both the CommonJS and the ESM output load. `tsc-multi.json` has two targets, `.js` CommonJS and `.mjs` ESNext, each sharing its helpers in `internal/tslib`, over `tsconfig.build.json`. `tsconfig.build.json` extends the root config over `dist/src` with `paths` into `dist/src`. `tsconfig.deno.json` checks `dist-deno`. `scripts/lint` runs eslint, builds, runs `tsc`, attw and publint. **`scripts/mock` and `scripts/test` run the Steady mock server (`@stdy/cli` 0.20.2, health probed on port 4010), not Prism.** `ci.yml` has three jobs, `lint`, `build` and `test`, on Node 20; each bootstraps and runs `build-all`. **Still UNCONFIRMED:** where `tsc-multi` comes from (TS-5's "a Stainless GitHub release"). The repo's `package.json` was outside the pinned scope, and the published one has no `devDependencies` | AN `scripts/*`, `tsc-multi.json`, `tsconfig.*.json`, `.github/workflows/ci.yml` |

#### CF-M2c rows 1 to 8, observed at CF

| Row | Observed behaviour | Location |
|---|---|---|
| CF-M2c 1 | **Observed.** `ExcludeUpdateParams` holds `account_id` and then `body`, an array of `PoliciesAPI.SplitTunnelExcludeParam`. `update` destructures `account_id` and `body`, and sends `body` as the request body of a paginated `put` (`getAPIList` over `SinglePage`). The same form is in `default/excludes.ts` | CF `zero-trust/devices/policies/custom/excludes.ts`: `BaseExcludes.update`, `ExcludeUpdateParams` |
| CF-M2c 2 | **Observed: a union of per-variant params interfaces.** `ApplicationCreateParams` is a union of **13** `ApplicationCreateParams.<Variant>` interfaces, declared in an `export declare namespace`. The nearby spec has 14 variants, so it is newer than the spec CF was built from. Each variant lists its required fields, then the optional path fields `account_id` and `zone_id`, then its optional fields, all with location prefixes. `create` destructures `account_id` and `zone_id` and sends the rest as the body. It also enforces that exactly one of the two path fields is given, and throws `CloudflareError` otherwise | CF `zero-trust/access/applications/applications.ts`: `ApplicationCreateParams`, `BaseApplications.create` |
| CF-M2c 3 | **Observed: not a union at CF.** `MitigationReviewParams` is one interface: `account_id`, then the optional body fields `appeals`, `data` and `type`. Its nested object types sit in an `export namespace` (not `declare`). `review` destructures `account_id`, spreads the rest as the body, and posts it as a paginated call. CF was built from an older spec than CS, so whether CS's `oneOf` body would be written this way is UNCONFIRMED | CF `abuse-reports/mitigations.ts`: `BaseMitigations.review`, `MitigationReviewParams` |
| CF-M2c 4 | **Observed for `allOf`; no CF form for `object`.** `AccountUpdateParams` flattens the single-reference `allOf` body into fields: `account_id` (path), then the required body fields `id`, `name` and `type`, then the optional ones. `update` destructures `account_id` and sends the rest as the body. CF has no builds-trigger environment-variables resource (see above), so the additional-properties-only `object` body has no observed form. The 66 split stays UNCONFIRMED | CF `accounts/accounts.ts`: `AccountUpdateParams`, `BaseAccounts.update` |
| CF-M2c 5 | **Observed, with the wire defect.** `OrganizationRevokeUsersParams` has `query_devices` (`Query param:`) and `body_devices` (`Body param:`). `revokeUsers` destructures `account_id`, `zone_id` and `query_devices`, sends the query `{ devices: query_devices }`, and spreads the rest, `body_devices` included, **unrenamed** as the body. So CF sends `body_devices` on the wire, which TS-3 records as a defect not to copy. The test `revokeUsers: required and optional params` passes both fields, but CF marks it `test.skip` ("investigate broken test"). Brand protection's `QueryCreateParams` (`BaseQueries.create`) repeats the form with `query_scan`/`body_scan` and `query_tag`/`body_tag`, its query naming `scan` and `tag` | CF `zero-trust/organizations/organizations.ts`: `BaseOrganizations.revokeUsers`; `brand-protection/queries.ts`; `tests/api-resources/zero-trust/organizations/organizations.test.ts` |
| CF-M2c 6 | **Observed.** `ApplicationType`/`ApplicationTypeParam` (identical string-literal unions) and `AllowedIdPs`/`AllowedIdPsParam` (both `string`) are pairs in `applications.ts`. `SplitTunnelExclude`/`SplitTunnelExcludeParam` is a pair of unions over two namespace variants in `policies.ts`. Each pair is written from one schema | CF `zero-trust/access/applications/applications.ts`, `zero-trust/devices/policies/policies.ts` |
| CF-M2c 7 | **Observed.** A params field with no description gets a bare prefix with no colon: `ExcludeUpdateParams.account_id` reads `Path param`, and `body` reads `Body param`. A single-location params type gets no prefix (`ExcludeGetParams.account_id` has no doc) | CF `zero-trust/devices/policies/custom/excludes.ts` |
| CF-M2c 8 | **Observed, cause still UNCONFIRMED.** `data-tag-categories/` holds the category resource (`create`, `update`, `list`, `delete`, `get`) and nested `data-tags`. The update body's tag item, the CS `allOf` of a reference and an object adding `id`, is written as one plain interface, `DataTagCategoryUpdateParams.Tag`: optional nullable `id`, then the referenced fields. It has no index signature. CF has no category-template resource at this commit. Whether the 6 pruned methods' `indexSignatureConflict` comes from this shape stays UNCONFIRMED, because CF was built from an older spec | CF `zero-trust/dlp/data-tag-categories/data-tag-categories.ts`: `DataTagCategoryUpdateParams` |

### Related

- [OpenAPI extensions](openapi-extensions.md), [resources and models](config-reference-resources.md) and
  [client and runtime](config-reference-client-and-runtime.md): what each key means.
- [TypeScript target](targets/typescript.md): the target's keys and editions.
- [Open questions](../06-decisions/open-questions.md), Q11 to Q29: what is still unknown.



---

# Targets

<!-- source: 03-stainless-reference/targets/cli.md -->

## CLI target — `targets.cli`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records what the Stainless **CLI target** generated: a
command line tool for the customer's API. It is not the Stainless `stl` CLI, which is covered in
[platform workflow](../platform-workflow.md). The owning stainlex feature is
[F30](../../02-spec/f30-cli-target.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [CLI] | https://www.stainless.com/docs/cli/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.cli` and `resources.*.methods.*.cli`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/cli-generator-general-availability |
| [RS] | https://releases.sh/stainless/stainless-com-changelog (third-party mirror of the Stainless changelog) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **GA on 2026-01-29** [GA]. The announcement lists:
  - paging of streaming and paginated output through a terminal pager;
  - generated man pages and `--help`;
  - shell completion;
  - an interactive TUI for nested data;
  - suitability for AI agents that run shell commands.
- **2026-03-03:** generated CLIs gained raw binary downloads to a configurable output path [RS]. Raw 02
  records the flag as `--output`; the flag name is **UNCONFIRMED** against the docs.
- Reference repository: `stainless-api/stainless-api-cli`, which is the Stainless API's own CLI,
  generated by this target [CLI].

### Requirements

- **It wraps the Go SDK.** `targets.go` must be enabled, and the Go SDK must have a public production
  repo [CLI].
- **Go 1.22 or later** is needed only to build or install locally. End users installing through Homebrew
  or a release binary need no Go [CLI].
- **Deeply nested parameters are awkward as flags.** Users may need to pass them as JSON or YAML [CLI].

### What is generated and its shape

**Command shape**
- The form is `<binary> [resource [sub-resource…]] <method> --flag value` [CLI].
- Methods on `$client` become top-level commands.
- Method names and flags are kebab-case, for example `current-status` and `--full-name` [CLI].
- Nested body fields are addressed with dotted flags, for example `--name.full-name` [CLI].

**Input**
- `--help` works at every level [CLI].
- A request body can be piped on stdin as JSON or YAML [CLI].
- **Files** [CLI]:
  - A value of the form `@path` uploads the file. This works inside JSON/YAML blobs too.
  - `\@` escapes a literal leading `@`.
  - For JSON endpoints the CLI sniffs the file type and sends text as a string, or binary as a base64
    string.
  - An explicit encoding prefix such as `@data://` forces the choice.

**Top-level flags** [CLI]
- `--help`/`-h`, `--version`/`-v`
- `--base-url`
- `--format`
- `--debug`: logs HTTP requests and responses.

**Authentication and configuration**
- Environment variable names come from `client_settings.opts.*.read_env`, the same mechanism the SDKs
  use [CLI].
- Stainless recommends environment variables over flags in CI, to keep secrets out of logs [CLI].

**Output formats** (`--format`) [CLI][R]

| Value | What it prints |
|---|---|
| `auto` | Currently means `json` |
| `json` | Formatted, syntax-highlighted JSON (the default display) |
| `jsonl` | JSON on a single line |
| `raw` | The server's response bytes as received |
| `yaml` | YAML |
| `pretty` | A boxed, human-readable, YAML-like layout |
| `explore` | An interactive TUI. Vim/arrow keys navigate, `p` prints, `r` shows raw, `q` quits. Uses `$PAGER` (default `less`) |

**Transforms**
- `--transform` filters or reshapes the response with a GJSON query [CLI].
- `--transform-error` applies the same to error responses [CLI].
- `resources.*.methods.*.cli.filter` sets a per-method default GJSON filter, which `--filter` overrides
  [R].

**Errors**
- `targets.cli.default_error_format` sets how error responses are rendered.
- It can be overridden by a method-level `cli.error_format` and by the `--format-error` flag [R].
- The method-level `error_format` key does **not** appear in the method's `cli` object in [R]; it is
  **UNCONFIRMED**.

**Pagination**
- Paginated endpoints stream items lazily into the terminal pager and fetch more pages as the user
  scrolls [CLI].
- The CLI backs off on HTTP 429 according to the response headers [CLI].

**Man pages and completions**
- Man pages are produced for published builds. Locally, `./scripts/run @manpages` writes them to
  `./man/man1/` [CLI].
- Tab completion is provided for Bash, Zsh and Fish, and is bundled with Homebrew installs [CLI].

**Local testing**
- `./scripts/run <resource> <method> …` runs the CLI from the repo.
- `go install ./cmd/<binary>` installs it [CLI].

**Unsupported cases** — each raises a warning and omits the method [D]:
- non-HTTP methods: `CLI/UnsupportedMethodType`;
- cookie parameters: `CLI/UnsupportedCookie`;
- unsupported content types: `CLI/UnsupportedContentType`.

### Editions

| Edition | Change |
|---|---|
| `cli.2025-10-08` | The initial CLI edition, and the default when `edition` is absent [CLI][R] |

See [editions](../editions.md).

### Config keys

All keys are from [R]. Keys every target shares are in [config reference — targets](../config-reference-targets.md).

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.cli.edition` | string | oldest (`cli.2025-10-08`) | Target edition |
| `targets.cli.binary_name` | string | the repository name | Name of the binary |
| `targets.cli.default_format` | `auto` \| `explore` \| `json` \| `jsonl` \| `pretty` \| `raw` \| `yaml` | — (`auto` behaves as `json`) | Default output format for every method |
| `targets.cli.default_json_get_format` | same enum | — | Default for GET endpoints that return JSON (not binary). Overrides `default_format` for them |
| `targets.cli.default_error_format` | same enum | — | Default rendering of error responses |
| `targets.cli.options.go_module_path_override` | string | `{host}/{full_name}` | Custom Go module path. The major-version suffix is still appended |
| `targets.cli.options.go_sdk_package` | string | — | Which Go SDK package the CLI wraps |
| `targets.cli.options.go_sdk_version` | string | — | Which Go SDK version the CLI wraps |
| `targets.cli.options.go_language_version` | string | — | Go version to build with |
| `targets.cli.publish.release_environment` | string | `codeflow.release_environment` | GitHub environment for the GoReleaser publish workflow |
| `targets.cli.publish.macos` | boolean \| object (empty) | — | macOS signing and notarisation of release binaries. The object form has no documented fields |
| `targets.cli.publish.homebrew.tap_repo` | string (required when `homebrew` is set) | — | Tap repository, e.g. `org/homebrew-tools` |
| `targets.cli.publish.homebrew.homepage` | string | — | Formula homepage |
| `targets.cli.publish.homebrew.description` | string | — | Formula description |
| `resources.*.methods.*.cli.enabled` | boolean | `true` [SCH] | Whether the method becomes a CLI command |
| `resources.*.methods.*.cli.filter` | string (GJSON) | — | Default response filter. Overridden by `--filter` |
| `resources.*.methods.*.cli.format` | `auto` \| `explore` \| `json` \| `pretty` \| `raw` \| `yaml` | target default | Per-method output format. Note that `jsonl` is absent from this enum in [R] |

### Registry and secrets

- **Mechanism.** Releases are built with GoReleaser as cross-platform binaries on GitHub Releases,
  installed through a Homebrew tap, or with `go install …/cmd/<binary>@latest` [CLI].
- **Homebrew tap** [CLI]:
  - Create a public repo whose name starts with `homebrew-`.
  - Create a fine-grained GitHub token with read/write on that repo's Contents and Pull requests.
  - Store the token as the secret `HOMEBREW_TAP_GITHUB_TOKEN`.
- **macOS notarisation** [CLI]:
  - Needs an Apple Developer account.
  - Secrets:
    - `MACOS_SIGN_P12`: the base64 `.p12` certificate.
    - `MACOS_SIGN_PASSWORD`
    - `MACOS_NOTARY_KEY`: the base64 `.p8` API key.
    - `MACOS_NOTARY_KEY_ID`
    - `MACOS_NOTARY_ISSUER_ID`
  - A `notarize` block goes in `.goreleaser.yml`.
  - A quarantine-removal workaround exists for testing only.
- **Secret scoping.** Stainless advises putting these secrets in a GitHub environment restricted to `main`
  (for example `production`) and pointing `targets.cli.publish.release_environment` at it, so that
  feature-branch workflows cannot read them [CLI].
- Release PR and versioning mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F30 — CLI target](../../02-spec/f30-cli-target.md).
- It depends on the Go target, [F23](../../02-spec/f23-go.md).
- Keys: [config reference — targets](../config-reference-targets.md) and
  [config reference — resources](../config-reference-resources.md).

### Open items

- The binary-download flag name (`--output`) and its config, if any (**UNCONFIRMED**).
- The method-level `cli.error_format` key, named in [R]'s prose but absent from the schema
  (**UNCONFIRMED**).
- The default of `resources.*.methods.*.cli.enabled`: resolved, `true` [SCH].
- What `targets.cli.publish.macos` does when it is `true` but no notarisation secrets are set
  (**UNCONFIRMED**).
- Whether streaming (SSE) endpoints print incrementally. The GA note mentions streaming and paging
  together (**UNCONFIRMED** detail).

<!-- source: 03-stainless-reference/targets/csharp.md -->

## C# target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `csharp` target did, so stainlex's
[F28](../../02-spec/f28-csharp.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [CS] | https://www.stainless.com/docs/sdks/csharp/ |
| [R] | https://www.stainless.com/docs/reference/config/ (C# section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/c-sdk-generator-is-generally-available |
| [AC] | https://platform.claude.com/docs/en/api/sdks/csharp (customer docs for a Stainless-generated SDK; customer-specific values flagged) |
| [CO] | https://github.com/trycourier/courier-csharp (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2026-01-13** [CS], [GA].
- Showcase repos: anthropic-sdk-csharp, courier-csharp, arcade-dotnet [CS].

### Supported runtime versions

- Any environment implementing **.NET Standard 2.0** [GA], [AC].
- Observed target frameworks: .NET 8 and .NET Framework 4.7.2 (courier-csharp) [CO].
- C# language version 10 or 12 (`options.language_version`) [R].
- `options.dotnetStandardTests` runs unit tests on .NET Framework 4.6.2 to prove .NET Standard 2.0
  compatibility [R].
- Dependencies are minimal, mostly back-ports of newer .NET features and test tooling [GA].

### Language-specific API shape

Raw 02 marked most C# runtime behaviour UNCONFIRMED. The GA post and the published docs of the
Anthropic C# SDK (generated by Stainless) now confirm the shape below; values that the customer
overrides are flagged.

- **Client.** `new()` client reading API key and base URL from environment variables, or object
  initialisers (`new() { ApiKey = ... }`) [AC], [CO].
- **Method call shape.** `await client.Resource.Method(params)` where `params` is a `...Params` class and
  the result is a `Task<Model>` [AC], [CO].
- **Unions.** Implicit conversions into union types; `TryPick...` accessors to read a variant [GA], [AC].
- **Models.** Custom `Equals` overrides on non-streaming types [GA].
- **Per-call options.** `WithOptions(o => o with { ... })` on a client or service returns a modified
  view that reuses connection pools [AC].
- **Retries.** 2 by default for connection errors, 408, 409, 429 and 5xx; `MaxRetries` property [AC].
- **Timeouts.** `Timeout` (a `TimeSpan`). The Anthropic SDK's 10-minute default is a customer override;
  the generator default is **UNCONFIRMED** (assumed the shared 60 s contract).
- **Errors.** A base exception, an API exception with one subclass per status (400, 401, 403, 404, 422,
  429, 5xx, unexpected) and a shared 4xx parent, plus SSE, I/O and invalid-data exceptions [AC],
  [raw 02]. Class names carry the client prefix.
- **Pagination.** `Paginate()` returns `IAsyncEnumerable` across pages; manual `Items`, `HasNext()`,
  `Next()` [GA], [AC].
- **Streaming.** Methods with a `Streaming` suffix return `IAsyncEnumerable` (`await foreach`, LINQ
  friendly); SSE and JSONL [GA], [S], [AC].
- **Binary responses.** Return an `HttpResponse` that can be read as a `Stream` [AC]; uploads accept
  `Stream` and `byte[]`, lazily [GA].
- **Raw responses.** `client.WithRawResponse.Resource.Method(...)` exposes status, headers and
  `Deserialize()` [AC].
- **Response validation.** Lazy by default (invalid data throws only on access); `Validate()` or a
  `ResponseValidation` option for eager checks [AC].
- **Undocumented requests.** Supported [GA]; exact API **UNCONFIRMED**.
- **Logging.** `<PREFIX>_LOG=debug` [AC].
- **Diagnostics.** `CSharp/SchemaUnionDiscriminatorMissing`, `CSharp/CollapsedUnionHasRedundantModel`
  [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `csharp.2025-10-08` | Initial edition; used when the target has no `edition` [CS] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.csharp` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.csharp.package_name` | string (required) | — | Root package/namespace holding client, options and methods (e.g. `MyCompany.Client`) |
| `targets.csharp.edition` | `csharp.2025-10-08` \| string | oldest | Target edition |
| `targets.csharp.readme_title` | string | — | README heading |
| `targets.csharp.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.csharp.screencast` | string | — | README screencast URL |
| `targets.csharp.skip` | boolean | false | Skip this target |
| `targets.csharp.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.csharp.publish.nuget` | boolean (required) | — | Publish to NuGet |
| `targets.csharp.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.csharp.publish.release.branch` | string | — | release-please target branch |
| `targets.csharp.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.csharp.strong_name.originator_key` | string (required in object) | — | Base64 assembly originator key (`.snk`) |
| `targets.csharp.strong_name.public_key` | string (required in object) | — | Matching public key |
| `targets.csharp.options.language_version` | `"10"` \| `"12"` | `"12"` [SCH] | C# language version (not .NET version) |
| `targets.csharp.options.dotnetStandardTests` | boolean | `true` [SCH] | Also run unit tests on .NET Framework 4.6.2 |

Note the camelCase `dotnetStandardTests`, unlike every other snake_case key [R].

**Strong naming** [CS]: with both `strong_name` keys set, Stainless commits an `Open.snk` file to the repo
and signs at build and publish time. Microsoft recommends committing these keys because strong naming is
an identity mechanism, not a security one. The keys are generated with the .NET `sn` tool.

### Registry and secrets

- **NuGet.** Create an API key with the push privilege scoped to the package (or a glob), store it as
  repository secret `NUGET_API_KEY`, set `package_name` and `publish.nuget: true` [CS].

Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F28 C# target](../../02-spec/f28-csharp.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** generator default timeout; the undocumented-request API; custom HTTP client hook;
  exception base names without a customer prefix; nullable-vs-omitted representation.

<!-- source: 03-stainless-reference/targets/go.md -->

## Go target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `go` target did, so stainlex's
[F23](../../02-spec/f23-go.md) can match it. The Go SDK is also the foundation of the
[Terraform](terraform.md) and [CLI](cli.md) targets.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [GO] | https://www.stainless.com/docs/sdks/go/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Go section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [CC] | https://www.stainless.com/docs/sdks/configure/custom-code/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [X] | https://www.stainless.com/docs/openapi/extensions/ |
| [CL] | https://www.stainless.com/changelog/products/go |
| [V2] | https://www.stainless.com/changelog/go-sdk-generator-v2 |
| [LG] | https://github.com/lithic-com/lithic-go (README) |
| [AG] | https://github.com/anthropics/anthropic-sdk-go (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported** (GA) [GO]. Showcase repos: cloudflare-go, orb-go, knock-go [GO].
- **Generator V2** released 2025-05-07: no more `F(...)` wrapper constructors, pointer-free JSON model
  using `omitzero`, struct-based unions with shared-field access and generated variant helpers [CL], [V2].
  V2 is not backwards compatible with V1 and is enabled per target (`options.enable_v2`) [R].
- **Default path/query parameters** via client options shipped 2025-03-17 [CL].
- The config reference mentions a "Go V3" that always applies `nullable_map_items` [R]; no docs page or
  changelog entry describes V3. **UNCONFIRMED.**

### Supported runtime versions

- Not stated by the docs [GO]. Observed: Go 1.22+ (lithic-go) [LG], Go 1.25+ (anthropic-sdk-go) [AG];
  raw 02 saw 1.22–1.26 [raw 02]. `options.go_language_version` pins it explicitly [R].
- Modules at v2.0.0+ must carry the `/vN` suffix in the module path; Stainless appends it automatically
  [GO], [R].

### Language-specific API shape

- **Client.** `NewClient(...)` taking functional options from an `option` package, e.g.
  `option.WithAPIKey` (defaults to the environment variable) and `option.WithEnvironmentSandbox()`; client
  opts surface as extra request options [C], [LG]. The struct name is configurable (`client_name`).
- **Method call shape.** `client.Resource.Method(ctx, params, ...option.RequestOption)`; `context` is the
  first argument; create methods are named `New` [C], [LG].
- **Params.** V2: plain values with `param.Opt[T]`, `omitzero`, `param.Null` [raw 02]; V1 (Lithic style):
  `F()`, `Null()`, `Raw()` wrappers [LG]. Params types carry a `Param` suffix unless
  `remove_params_suffix` (V2 only) [R]; `Go/AddedParamsSuffix` warns when a suffix is added [D].
- **Responses.** Each struct has a `.JSON` metadata field exposing per-field presence/validity and raw
  JSON, plus `ExtraFields` for unknown properties [LG], [raw 02].
- **Unions.** V2 structs with `AsAny()` and generated variant helpers [S], [V2];
  `union_property_getters` and `subtle_union_naming` tune them [R].
- **Enums.** Aliases by default; `x-stainless-nominal: true` makes a distinct named type (Go only) [X].
- **Errors.** A single `*Error` type (via `errors.As`) with status code, `DumpRequest()` and
  `DumpResponse()`; transport errors are returned unwrapped [LG].
- **Retries and timeouts.** 2 retries by default (`option.WithMaxRetries`); no default overall timeout —
  callers use `context` deadlines; `option.WithRequestTimeout` applies per attempt [LG].
- **Pagination.** `ListAutoPaging()` iterator (`Next`, `Current`, `Err`) and `List()` returning a page with
  `GetNextPage()` [LG].
- **Streaming.** A separate `...Streaming` method returning an iterator (`Next`, `Current`, `Err`) [S].
- **Raw responses.** `option.WithResponseInto(&resp)` [LG].
- **Undocumented requests.** `client.Get` / `client.Post`; `option.WithJSONSet`, `option.WithQuerySet` [LG].
- **Middleware and HTTP client.** `option.WithMiddleware` (applied left to right) and
  `option.WithHTTPClient` [LG], [raw 02].
- **File uploads.** `io.Reader` params plus a helper to set filename and content type [LG], [raw 02].
- **Custom code in staging repos.** Imports of the production module path are resolved with a `replace`
  directive in `go.mod` while the SDK lives in `stainless-sdks` [CC].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change | Source |
|---|---|---|
| `go.2025-10-08` | Initial edition; used when the target has no `edition` | [GO] |
| `go.2026-2-3` | Listed in the config-reference enum only; content **UNCONFIRMED** | [R] |
| `go.2026-03-10` | Listed in the config-reference enum only; content **UNCONFIRMED** | [R] |
| `go.2026-04-15` | `options.nullable_map_items` defaults to true from this edition (the only documented effect) | [R] |

Note the irregular spelling `go.2026-2-3` exactly as it appears in [R]. The Go docs page, the editions
page and the Go changelog describe none of the three 2026 editions [GO], [E], [CL]. See
[editions](../editions.md).

### `targets.go` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.go.package_name` | string (required) | — | Name of the root package holding the client, options and methods |
| `targets.go.edition` | `go.2026-04-15` \| `go.2026-03-10` \| `go.2026-2-3` \| `go.2025-10-08` \| string | oldest | Target edition |
| `targets.go.readme_title` | string | — | README heading |
| `targets.go.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.go.screencast` | string | — | README screencast URL |
| `targets.go.skip` | boolean | false | Skip this target |
| `targets.go.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.go.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.go.publish.release.branch` | string | — | release-please target branch |
| `targets.go.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.go.options.go_module_path_override` | string | `{repository.host}/{repository.full_name}` | Custom module import path (major suffix still appended) |
| `targets.go.options.option_package_name` | string | `option` [SCH] | Name of the internal `option` package |
| `targets.go.options.client_name` | string | `Client` (constructor `NewClient`) | Client struct name; constructor becomes `New<Name>` |
| `targets.go.options.go_language_version` | string | — | Go version written into the module |
| `targets.go.options.code_style` | `v2` \| `v2_migration` \| `v1` \| null | — | Undocumented style selector; meaning **UNCONFIRMED** |
| `targets.go.options.enable_v2` | boolean | false | Enable the V2 generator (docs also mention a `migration` value) |
| `targets.go.options.union_property_getters` | boolean | `true` [SCH] | Getters for nested union properties without switching on the variant |
| `targets.go.options.subtle_union_naming` | boolean | — | Drop the `-Union` suffix and `Of-` variant prefix (not recommended for large APIs) |
| `targets.go.options.remove_params_suffix` | boolean | — | Drop the `-Param` suffix (V2 only; models can then not be shared by params and responses) |
| `targets.go.options.path_param_encoding` | boolean | true (encoding on) | false stops automatic URI-encoding of path params |
| `targets.go.options.escape_html_in_json` | boolean | true | Mirror the standard library's HTML escaping in JSON |
| `targets.go.options.nullable_map_items` | boolean | true from `go.2026-04-15` | Pointer element types for nullable map/array items (V2 only) |
| `targets.go.options.back_compat_options_field_name` | boolean | `true` [SCH] | false makes the client/service `options` field private |

Notes:
- The Go docs page configures a `targets.go.module_path` key [GO], but the config reference has no such
  key (it has `package_name` and `options.go_module_path_override`) [R]. **UNCONFIRMED** whether
  `module_path` was accepted; stainlex should diagnose it rather than drop it ([P1](../../01-principles/principles.md)).
- `targets.go.publish` is optional and has no registry flag: Go has no package registry upload [R], [GO].
- Extension `x-stainless-go-rename-response-model` (on a schema) appears only in the diagnostics page,
  attached to a Go params-suffix diagnostic [D].

### Registry and secrets

- No registry and no secrets. Merging the release PR creates a `vX.Y.Z` git tag, GoReleaser builds the
  release, and the Go module proxy caches the module; pkg.go.dev indexing may need a manual request after
  the first release [GO].
- Released versions are immutable in the proxy; fixes ship as new patch versions [GO].
- Install failures usually mean a private repo, tags without the `v` prefix, or a module path that does
  not match the repo URL [GO].

Publishing mechanics shared by all targets: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F23 Go target](../../02-spec/f23-go.md); consumers [F29 Terraform](../../02-spec/f29-terraform.md) and
  [F30 CLI](../../02-spec/f30-cli-target.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** content of `go.2026-2-3` and `go.2026-03-10`; the "Go V3" generator; `code_style`
  semantics; whether `enable_v2` accepted the string `migration` (comment says so, type says boolean);
  `targets.go.module_path`; the default minimum Go version.

<!-- source: 03-stainless-reference/targets/java.md -->

## Java target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `java` target did, so stainlex's
[F24](../../02-spec/f24-java.md) can match it. Its sibling is the [Kotlin target](kotlin.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [JV] | https://www.stainless.com/docs/sdks/java/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Java section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [KJ] | https://www.stainless.com/docs/design/kotlin-and-java/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/java-kotlin-general-availability |
| [MV] | https://www.stainless.com/changelog/staging-maven-repos-for-java-builds |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (openai-java, lithic-java READMEs) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2025-03-07** together with Kotlin [JV], [GA].
  (Raw 02 recorded "May 2025"; the GA changelog entry dates it March 2025.)
- Showcase repos: openai-java, hiddenlayer-sdk-java, lithic-java, modern-treasury-java [JV].
- Since 2026-02-18 every successful Java build also produced a hosted staging Maven repository for early
  testing, matching the npm/PyPI preview packages [MV]. Hosted; no stainlex equivalent beyond local
  artefacts ([P8](../../01-principles/principles.md)).

### Supported runtime versions

- Java 8+ observed in generated READMEs [raw 02]; automatic cleanup of unreachable resources such as the
  HTTP client needs Java 9+ [GA].
- Jackson 2.13.4 or later [GA].
- The Java SDK is **implemented in Kotlin** to share code (including custom code) with the Kotlin SDK;
  custom Java code goes in a `java/` directory beside `kotlin/` [KJ].

### Language-specific API shape

- **Client.** Built from a builder, e.g. an `...OkHttpClient` under `<reverse_domain>.client.okhttp`
  (OkHttp is the default transport); a `-core` artifact plus a pluggable `HttpClient` interface allow
  other transports [R], [raw 02].
- **Models.** Immutable classes with builders; helper builder methods for lists and union members [GA],
  [raw 02].
- **Nullable vs omitted.** Nullable schemas surface as `java.util.Optional`; fields are wrapped in
  `JsonField` / `JsonValue` / `JsonMissing` so absent, null and unknown values stay distinguishable;
  unknown properties via `_additionalProperties()` [KJ], [raw 02].
- **Validation.** Responses validate lazily on property access; `validate()` or `responseValidation(true)`
  opt in to eager checks [raw 02].
- **Errors.** Status-specific exceptions (BadRequest, Unauthorized, PermissionDenied, NotFound,
  UnprocessableEntity, RateLimit, InternalServer, unexpected status) plus `IoException`,
  `RetryableException` and `InvalidDataException` [raw 02].
- **Async.** `.async()` returns a client whose methods return `CompletableFuture` [KJ], [raw 02].
- **Pagination.** Lazy iterables exposed as `java.util.stream.Stream` [KJ], [raw 02].
- **Streaming.** `createStreaming(params)` returns a closeable `StreamResponse` whose `stream()` yields
  events; SSE and JSONL supported [S], [GA].
- **Raw responses.** `withRawResponse()` [raw 02], [GA].
- **Undocumented requests.** `putAdditional*` builder methods for extra body/query/header values
  [raw 02].
- **Per-call options.** A `RequestOptions` argument (retries, timeout, headers) [raw 02].
- **Uploads and downloads.** Multipart fields accept `byte[]`, `InputStream` or `Path` and stream without
  buffering; binary responses return a streamable body [GA].
- **Logging.** `logLevel()` [raw 02].
- **Platform headers.** Adds `X-Stainless-Kotlin-Version` and `X-Stainless-OS-Version` [C].
- **Unsupported.** Alias models (`type: alias`) cannot be generated for Java/Kotlin
  (`Java/UnsupportedAliasModel`) [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `java.2025-10-08` | Initial edition; used when the target has no `edition` [JV] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.java` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.java.reverse_domain` | string (required) | — | Package root, e.g. `com.example.api` |
| `targets.java.edition` | `java.2025-10-08` \| string | oldest | Target edition |
| `targets.java.readme_title` | string | — | README heading |
| `targets.java.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.java.screencast` | string | — | README screencast URL |
| `targets.java.skip` | boolean | false | Skip this target |
| `targets.java.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.java.publish.maven` | boolean \| object (required) | — | Publish to Maven Central |
| `targets.java.publish.maven.group_id` | string | `reverse_domain` | Maven groupId |
| `targets.java.publish.maven.artifact_id` | string | `<organization.name>-java` | Maven artifactId |
| `targets.java.publish.maven.sonatype_platform` | `portal` \| `ossrh` | `ossrh` [JV] | Sonatype flow; new publishers should use `portal` |
| `targets.java.publish.maven.sonatype_host` | string | `s01.oss.sonatype.org` [SCH] | Sonatype host override (undescribed) |
| `targets.java.publish.docs` | boolean | `true` [SCH] | Include generated HTML docs in the published JAR |
| `targets.java.publish.proguard` | boolean | `true` [SCH] | Include ProGuard keep rules in the JAR |
| `targets.java.publish.graalvm_metadata` | boolean | — | Include GraalVM reachability metadata in the JAR |
| `targets.java.publish.spring_boot_starter` | boolean | — | Also generate and publish a Spring Boot starter artifact |
| `targets.java.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.java.publish.release.branch` | string | — | release-please target branch |
| `targets.java.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.java.options.gradle_properties.jvm_min_memory` | string | `2g` | Gradle JVM minimum heap (`8g`, `8192m` style) |
| `targets.java.options.gradle_properties.jvm_max_memory` | string | `8g` | Gradle JVM maximum heap |

Diagnostics specific to Java include `Java/NameIsReserved`, `Java/NestedAndParentClassNamesConflict`,
`Java/NameNotAllowed`, `Java/SchemaUnionDiscriminatorMissing`, `Java/CollapsedUnionHasRedundantModel`,
`Java/UnsupportedAliasModel` [D]; see the [diagnostics catalogue](../diagnostics-catalogue.md).

### Registry and secrets

Maven Central via Sonatype [JV]:

1. Choose the flow: Central Portal (`sonatype_platform: portal`, recommended for new publishers) or legacy
   OSSRH (the default, kept for backward compatibility).
2. Register a namespace equal to the reverse-DNS form of a domain you own, and prove ownership with a DNS
   TXT record (Portal: the verification key; OSSRH: the JIRA ticket ID).
3. Generate a GPG key pair, publish the public key to a keyserver.
4. Add repository secrets `SONATYPE_USERNAME`, `SONATYPE_PASSWORD` (account password for OSSRH, user
   token for Portal), `GPG_SIGNING_KEY` (armored private key) and `GPG_SIGNING_PASSWORD`.

The Kotlin target uses the same process [JV]. Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F24 Java target](../../02-spec/f24-java.md); sibling [F25 Kotlin](../../02-spec/f25-kotlin.md);
  publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** what `sonatype_host` changes; the generator's default Java floor (8+ observed only);
  default values of `docs`, `proguard`, `graalvm_metadata`, `spring_boot_starter`.

<!-- source: 03-stainless-reference/targets/kotlin.md -->

## Kotlin target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `kotlin` target did, so stainlex's
[F25](../../02-spec/f25-kotlin.md) can match it. It shares almost everything with the
[Java target](java.md); this page lists only what differs plus the full key table.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [KT] | https://www.stainless.com/docs/sdks/kotlin/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Kotlin section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [KJ] | https://www.stainless.com/docs/design/kotlin-and-java/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [GA] | https://www.stainless.com/changelog/java-kotlin-general-availability |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (lithic-kotlin README) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; GA announced **2025-03-07** together with Java [KT], [GA].
- Showcase repos: dodopayments-kotlin, lithic-kotlin, modern-treasury-kotlin, finch-api-kotlin (the
  docs list mirrors Java's with Kotlin repos) [KT].

### Why a separate SDK from Java

Stainless generates two SDKs because one surface cannot be idiomatic for both languages [KJ]:

| Concern | Java SDK | Kotlin SDK |
|---|---|---|
| Nullable schema | `Optional<T>` | Kotlin nullable type `T?` |
| Lazy iteration (pagination) | `Stream` | `Sequence` |
| Async | `CompletableFuture` | `suspend` functions (with `Flow` for paging per [raw 02]) |

### Supported runtime versions

- Not stated by the docs [KT]. Shares the Java SDK's Jackson ≥ 2.13.4 dependency floor [GA].
  Minimum Kotlin and JVM versions are **UNCONFIRMED**.

### Language-specific API shape

Same as [Java](java.md) unless noted: immutable models with builders, `JsonField`-style field wrappers,
lazy response validation, OkHttp default transport with a pluggable `HttpClient`, `withRawResponse()`,
`putAdditional*` extras, `RequestOptions`, `logLevel()`, and the same error classes [raw 02], [GA].

- **Nullability** is expressed with Kotlin nullable types rather than `Optional` [KJ].
- **Async** uses coroutines (`suspend`) [KJ].
- **Pagination** iterates lazily as a `Sequence` [KJ].
- **Streaming.** The streaming guide shows `createStreaming(params)` consumed inside `use { ... }` and read
  through `stream()` [S]. raw 02 had marked Kotlin streaming exposure UNCONFIRMED; this example resolves
  the call shape, but whether a `Flow`-based variant also exists is **UNCONFIRMED**.
- **Platform headers.** `X-Stainless-Kotlin-Version`, `X-Stainless-OS-Version` [C].
- Alias models are unsupported for Java and Kotlin (`Java/UnsupportedAliasModel`) — see
  [diagnostics catalogue](../diagnostics-catalogue.md).
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `kotlin.2025-10-08` | Initial edition; used when the target has no `edition` [KT] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.kotlin` keys

Source for every row: [R], unless stated. The key set is identical to Java's.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.kotlin.reverse_domain` | string (required) | — | Package root, e.g. `com.example.api` |
| `targets.kotlin.edition` | `kotlin.2025-10-08` \| string | oldest | Target edition |
| `targets.kotlin.readme_title` | string | — | README heading |
| `targets.kotlin.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.kotlin.screencast` | string | — | README screencast URL |
| `targets.kotlin.skip` | boolean | false | Skip this target |
| `targets.kotlin.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.kotlin.publish.maven` | boolean \| object (required) | — | Publish to Maven Central |
| `targets.kotlin.publish.maven.group_id` | string | `reverse_domain` | Maven groupId |
| `targets.kotlin.publish.maven.artifact_id` | string | documented as `<organization.name>-java` (text copied from Java; **UNCONFIRMED** for Kotlin) | Maven artifactId |
| `targets.kotlin.publish.maven.sonatype_platform` | `portal` \| `ossrh` | `ossrh` [KT] | Sonatype publishing flow |
| `targets.kotlin.publish.maven.sonatype_host` | string | `s01.oss.sonatype.org` [SCH] | Sonatype host override (undescribed) |
| `targets.kotlin.publish.docs` | boolean | `true` [SCH] | Include HTML docs in the JAR |
| `targets.kotlin.publish.proguard` | boolean | `true` [SCH] | Include ProGuard keep rules |
| `targets.kotlin.publish.graalvm_metadata` | boolean | — | Include GraalVM reachability metadata |
| `targets.kotlin.publish.spring_boot_starter` | boolean | — | Also publish a Spring Boot starter |
| `targets.kotlin.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.kotlin.publish.release.branch` | string | — | release-please target branch |
| `targets.kotlin.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.kotlin.options.gradle_properties.jvm_min_memory` | string | `2g` | Gradle JVM minimum heap |
| `targets.kotlin.options.gradle_properties.jvm_max_memory` | string | `8g` | Gradle JVM maximum heap |

### Registry and secrets

Identical to Java: Maven Central through Sonatype Central Portal or OSSRH, with secrets
`SONATYPE_USERNAME`, `SONATYPE_PASSWORD`, `GPG_SIGNING_KEY`, `GPG_SIGNING_PASSWORD` [KT]. Steps are on the
[Java page](java.md#registry-and-secrets); shared mechanics on [repo and release](../repo-and-release.md).

### Stainlex owner

- [F25 Kotlin target](../../02-spec/f25-kotlin.md); sibling [F24 Java](../../02-spec/f24-java.md);
  publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** Kotlin/JVM version floors; default `artifact_id` suffix for Kotlin; whether streaming
  also offers a `Flow`; `sonatype_host` semantics.

<!-- source: 03-stainless-reference/targets/mcp.md -->

## MCP server — `targets.typescript.options.mcp_server`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records how Stainless generated a **Model Context Protocol
(MCP) server** from an API.

The MCP server is **not a target of its own**. It is an option of the TypeScript target, generated as a
subpackage of the TypeScript SDK. The owning stainlex feature is [F31](../../02-spec/f31-mcp-server.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [MCP] | https://www.stainless.com/docs/mcp/ |
| [PERM] | https://www.stainless.com/docs/mcp/permissions/ |
| [REM] | https://www.stainless.com/docs/mcp/remote/ |
| [OA] | https://www.stainless.com/docs/mcp/oauth/ |
| [DK] | https://www.stainless.com/docs/mcp/docker/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.typescript.options.mcp_server`, `resources.*.mcp`, `resources.*.methods.*.mcp`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- The docs label MCP server generation **experimental** [MCP].
- **Two hosted pieces are deprecated:**
  - Stainless-hosted remote servers at `<project>.stlmcp.com`, which were a paid feature [REM];
  - the Stainless-hosted code-execution sandbox (`--code-execution-mode=stainless-sandbox`). Once it is
    retired the code tool can return `410 Gone`, and users should switch to local execution [MCP].
- **History.** Earlier generations exposed one tool per endpoint, with a per-tool `jq_filter`
  (raw 02, July 2025). The current docs describe only the two-tool design below. The exact switch date
  is **UNCONFIRMED**.

### Requirements

- **A TypeScript target.** The server lives at `packages/mcp-server` in the TypeScript SDK repo [MCP].
- **Deno** for local code execution, either installed on the host or added as an npm dependency. Without
  it, the code tool returns an error [MCP].
- **Node and npx** to run the published package (**UNCONFIRMED** minimum Node version).

### What is generated and its shape

**Two tools, not one per endpoint** [MCP]
- **Code execution tool.**
  - The model submits TypeScript that runs against the generated SDK, and the tool returns whatever that
    code returns or prints.
  - `--code-execution-mode=local` runs the code in a Deno subprocess.
  - The subprocess may read the server's install directory and environment variables, and may reach the
    API host. It may not write files, spawn processes or reach other hosts.
- **Docs search tool.**
  - It looks up SDK usage documentation.
  - The documentation is LLM-oriented Markdown, served by a public Stainless API built from the latest
    spec and config.
  - That API is on by default and can be switched off in Studio.
  - `enable_docs_tool` requires that API [MCP][R].
- **Disabling both tools** is an error: `MCP/NoToolsEnabled` [D].

**Code-execution permissions** [PERM]
- **Three settings**, under `code_exec_permissions` in config or as flags on the server:
  - `allow_http_gets` / `--allow-http-gets`
  - `allowed_methods` / `--allowed-methods`: regex list
  - `blocked_methods` / `--blocked-methods`: regex list
- **Resolution:**
  - Patterns match dotted SDK method names, such as `users.messages.list`.
  - The allowed set is the `allowed_methods` matches, plus every GET method when `allow_http_gets` is
    true; `blocked_methods` matches are then removed.
  - If neither allow setting is given, everything not blocked is allowed.
  - Flags override config values.
- **Not a security boundary.** Enforcement is static analysis of the submitted code, so it can be
  bypassed by obfuscation. Stainless says real protection must come from scoped API credentials.

**Tool selection metadata** [R]
- `mcp` on a resource or method turns tool generation on or off.
- `tags` let end users filter which resources and endpoints are included.
- On a method, `tool_name` and `description` override the defaults.
- These keys date from the one-tool-per-endpoint design. How they apply under the two-tool design is
  **UNCONFIRMED**.

**Transports** [REM]
- **stdio** (local) is the default.
- `--transport=http --port=<n>` serves Streamable HTTP for remote use.
- Stainless suggests MCP Inspector for testing, and `mcp-remote` for stdio-only clients.

**Authentication** [REM][OA]
- **Header-based auth:** the same scheme the TypeScript SDK uses, for example Bearer or Basic.
- **Public servers:** the server can hold an API key in its environment.
- **OAuth-capable APIs:** set `oauth_resource_metadata.authorization_servers` (plus optional
  `scopes_supported`) so clients are redirected to the authorisation server. Deploying anywhere requires
  dynamic client registration.
- **Pre-registered OAuth apps** (Google-style, with no dynamic registration):
  - Set an `oauth_authorization_flow` block with `token_url`, `authorization_url` and `scopes` [OA].
  - Run the server with `--oauth-client-id` and `--oauth-client-secret`.
  - The server then runs the whole authorisation-code flow and refreshes the token.

**Cloudflare Worker** [REM]
- `generate_cloudflare_worker: true` emits `packages/mcp-server/cloudflare-worker`. This is a Worker that
  acts as its own OAuth server: it collects API keys on a consent screen and issues the MCP client a
  token for that server.
- The consent screen is configured through a generated `ServerConfig` with `clientProperties` of type
  `string`, `number`, `password` or `select`.
- The Worker cannot run local code execution. Remote servers that need the code tool should use the
  Docker image instead.

**Distribution** [MCP][DK]
- **npm:** published with the same version as the SDK, as `<npm-package>-mcp` by default, and run with
  `npx`.
- **MCPB bundle:** attached to every GitHub release for one-click install.
- **Deeplinks:** install buttons in the README for Cursor, VS Code and Claude Code.
- **Docker image:**
  - Set `mcp_server.publish.docker`.
  - Generated files: `Dockerfile`, `.dockerignore`, `bin/docker-tags` and a workflow.
  - Tags: the exact version, `latest` for stable releases, and pre-release tags.
  - Docker Hub is the default registry; `registry` overrides it, for example `ghcr.io`.

**Instructions**
- `instructions` is text sent to the client when the MCP session initialises. By default none is
  sent [R].

**Header**
- The server adds an `X-Stainless-MCP` header to requests (raw 02; **UNCONFIRMED** against current docs).

### Editions

The MCP server uses the **TypeScript editions** (`typescript.2025-10-08`, `typescript.2025-10-10`). It has
no edition line of its own [MCP]. See [TypeScript](typescript.md) and [editions](../editions.md).

### Config keys

Keys are documented in [R] unless noted. `code_exec_permissions.*` and `oauth_authorization_flow.*`
appear only in [PERM] and [OA], not in [R]'s schema.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.typescript.options.mcp_server` | boolean \| object | off | Generate the MCP server under `packages/mcp-server` |
| `targets.typescript.options.mcp_server.package_name` | string | `<typescript-package>-mcp` | npm name of the server package |
| `targets.typescript.options.mcp_server.enable_code_tool` | boolean | `true` [SCH] | Generate the code-execution tool |
| `targets.typescript.options.mcp_server.enable_docs_tool` | boolean | `true` [SCH] | Generate the docs-search tool. Needs the docs search API exposed |
| `targets.typescript.options.mcp_server.generate_cloudflare_worker` | boolean | — | Emit a deployable Cloudflare Worker with its own OAuth server |
| `targets.typescript.options.mcp_server.instructions` | string | no instructions | Text sent to clients at initialisation |
| `targets.typescript.options.mcp_server.enable_get_agentic_help_tool` | boolean | — | **Deprecated**, schema-only [SCH]: the get-agentic-help tool was removed from generation |
| `targets.typescript.options.mcp_server.host.stainless` | boolean (required in object) | — | **Deprecated**, schema-only [SCH]: published to Stainless hosting; replaced by a dashboard toggle |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.authorization_servers` | string[] (required in block) | — | Authorisation servers advertised to clients over Streamable HTTP |
| `targets.typescript.options.mcp_server.oauth_resource_metadata.scopes_supported` | string[] | — | Scopes advertised to clients |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.token_url` | string | — | Token endpoint for pre-registered OAuth apps [OA] |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.authorization_url` | string | — | Authorisation endpoint [OA] |
| `targets.typescript.options.mcp_server.oauth_authorization_flow.scopes` | string[] | — | Scopes requested [OA] |
| `targets.typescript.options.mcp_server.code_exec_permissions.allow_http_gets` | boolean | — | Allow every GET-backed method [PERM] |
| `targets.typescript.options.mcp_server.code_exec_permissions.allowed_methods` | string[] (regex) | all allowed | Methods to allow [PERM] |
| `targets.typescript.options.mcp_server.code_exec_permissions.blocked_methods` | string[] (regex) | — | Methods to block, applied after allows [PERM] |
| `targets.typescript.options.mcp_server.publish.docker` | false \| string \| object | — | Docker publishing. A string is the image name |
| `targets.typescript.options.mcp_server.publish.docker.image_name` | string (required in object) | — | Image name, e.g. `myorg/my-api-mcp` |
| `targets.typescript.options.mcp_server.publish.docker.registry` | string | `docker.io` [SCH] | Alternative registry |
| `targets.typescript.options.mcp_server.publish.docker.release_environment` | string | — | GitHub environment for the Docker publish workflow |
| `targets.typescript.options.mcp_server.publish.github.release_assets` | (string \| {name, path})[] | — | Extra files attached to GitHub Releases |
| `targets.typescript.options.mcp_server.publish.release.branch` | string | `main` [SCH] | release-please target branch |
| `targets.typescript.options.mcp_server.publish.release.prerelease` | boolean | `true` [SCH] | Mark GitHub Releases as pre-releases |
| `resources.*.mcp` | boolean \| object | — | Generate MCP tools for this resource |
| `resources.*.mcp.tags` | string[] | — | Tags end users can filter on |
| `resources.*.methods.*.mcp` | boolean \| object | — | Generate an MCP tool for this endpoint |
| `resources.*.methods.*.mcp.tags` | string[] | — | Filter tags for the endpoint |
| `resources.*.methods.*.mcp.tool_name` | string | derived | Override the tool name |
| `resources.*.methods.*.mcp.description` | string | the endpoint's description | Override the tool description |

**Runtime flags documented for the generated server** (these are not config keys) [MCP][PERM][REM][OA]:
- `--code-execution-mode=local|stainless-sandbox` (the second is deprecated)
- `--allow-http-gets`, `--allowed-methods`, `--blocked-methods`
- `--transport=http`, `--port`
- `--oauth-client-id`, `--oauth-client-secret`
- `--debug`, `--help`

### Registry and secrets

- **npm.** Published alongside the TypeScript SDK, so it uses the same npm credentials or OIDC setup. See
  [TypeScript](typescript.md) and [repo and release](../repo-and-release.md).
- **Docker** [DK]:
  - The repository **secret** `DOCKERHUB_TOKEN` holds a personal or organisation access token with
    read/write rights.
  - The repository **variable** `DOCKERHUB_USERNAME` holds the username or organisation name.
  - The image publishes when a release PR is merged, or when the workflow is run manually.
- **MCPB.** Attached to GitHub releases automatically [MCP].

### Stainlex owner

- Feature: [F31 — MCP server](../../02-spec/f31-mcp-server.md).
- It depends on the TypeScript target, [F21](../../02-spec/f21-typescript.md).
- Keys: [config reference — targets](../config-reference-targets.md) and
  [config reference — resources](../config-reference-resources.md).
- Stainlex does not host servers or sandboxes ([P8](../../01-principles/principles.md)). The
  `stainless-sandbox` mode and `*.stlmcp.com` hosting have no equivalent; local, Docker and Worker
  deployment cover those uses.

### Open items

- Defaults of `enable_code_tool` and `enable_docs_tool`: resolved, both `true` [SCH].
- How `resources.*.mcp` and `methods.*.mcp` (`tags`, `tool_name`, `description`) affect the two-tool
  design (**UNCONFIRMED**).
- `code_exec_permissions` and `oauth_authorization_flow` are missing from the published config schema;
  their exact types beyond the doc examples are **UNCONFIRMED**.
- The minimum Node and Deno versions (**UNCONFIRMED**).
- The date the docs-search API stopped being served after the wind-down. A stainlex equivalent must be
  served locally (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/openapi.md -->

## OpenAPI target — `targets.openapi`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records the Stainless **OpenAPI target**. That target
published the customer's spec, plus decorated variants of it, to a Git repository of its own. The owning
stainlex feature is [F32](../../02-spec/f32-openapi-target.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [OR] | https://www.stainless.com/docs/openapi/generate-repo/ |
| [DI] | https://www.stainless.com/docs/docs-integrations/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.openapi` and `openapi`) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- No maturity label appears on the target's page [OR].
- It has a dated edition line and is listed alongside the SDK targets in [R].
- Status recorded here: **available, label not stated**. Whether it was GA is **UNCONFIRMED**.

### Why it exists

Stainless gives four uses for the repo [OR]:
- a stable public URL that docs sites can point at;
- a Git history of API changes, whose commit messages are the
  [AI-generated commit messages](../platform-workflow.md) when those are enabled;
- a place to accept issues and pull requests against the spec;
- a way to publish the transformed and code-sample variants next to the base spec.

### What is generated

**Repos**
- Every Stainless build pushes the specs to a staging repo, `stainless-sdks/<project>-openapi`, and to
  the linked production repo [OR].
- No publishing setup is needed beyond linking `production_repo` [OR].

**Default files.** Which files appear depends on the rest of the config [OR]:

| File | When it appears | Contents |
|---|---|---|
| `openapi.json` or `openapi.yml` | always | The base input spec |
| `openapi.with-transforms.yml` | when `openapi.transforms` is set | The spec after the [transforms](../config-reference-readme-openapi-settings.md) have run |
| `openapi.with-code-samples.yml` | when `openapi.code_samples` is set | The spec with SDK snippets under `x-codeSamples` (or the provider-specific field) |

**Custom file set**
- `targets.openapi.options.files` replaces the defaults with an explicit map [OR][R]:
  - each key is an output filename;
  - its `with` list chooses which features are applied: `code-samples`, `transforms`, both, or neither.
- For example, one file can carry the base spec while a second carries both transforms and samples.

**Relation to the "documented spec"** [DI]
- The spec decorated with code samples is also exposed in two other ways:
  - as an output of the GitHub Action, `documented_spec_path`;
  - at a Stainless-hosted "published documented spec URL" that Studio switches on.
- The OpenAPI target is the third, repository-based route.
- The provider-to-extension mapping (`x-codeSamples`, `x-readme.samples-languages`, `x-stainless-snippets`)
  is set by `openapi.code_samples`. It is documented in [docs platform](../docs-platform.md) and the
  [config reference](../config-reference-readme-openapi-settings.md).

### Editions

| Edition | Change |
|---|---|
| `openapi.2025-10-08` | The initial OpenAPI-target edition, and the default when `edition` is absent [OR][R] |

See [editions](../editions.md).

### Config keys

All keys are from [R]. The shared target keys (`readme_title`, `production_repo`, `screencast`, `skip`,
`keep_files`) are in [config reference — targets](../config-reference-targets.md). This target documents no
`publish` block.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.openapi.edition` | string | oldest (`openapi.2025-10-08`) | Target edition |
| `targets.openapi.production_repo` | string \| null | — | Repo the spec files are pushed to on every build. `#branch` is optional; the default branch is `main` |
| `targets.openapi.options.files` | map of filename → object | the default set above | An explicit list of output files |
| `targets.openapi.options.files.*.with` | array of `code-samples` \| `transforms` (required) | — | The features applied to that file. An empty array gives the base spec |

The spec-level keys that feed this target (`openapi.transforms`, `openapi.code_samples`,
`openapi.code_sample_languages`) are documented in
[config reference — readme, openapi and settings](../config-reference-readme-openapi-settings.md).

### Registry and secrets

- No package registry is involved. Publishing means a push to the production repo on every build; there
  is no release PR or tag step [OR].
- Whether release-please runs on this repo is **UNCONFIRMED**.
- General repo mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F32 — OpenAPI target (decorated spec)](../../02-spec/f32-openapi-target.md).
- The decorated content comes from [F5 — transforms](../../02-spec/f05-openapi-transforms.md) and
  [F36 — code samples](../../02-spec/f36-code-samples.md).
- Stainlex writes the files from the user's own CI. The hosted "documented spec URL" has no stainlex
  equivalent ([P8](../../01-principles/principles.md)).

### Open items

- Whether the base file is named `.json` or `.yml`. [OR] says it follows the input format; the exact rule
  is **UNCONFIRMED**.
- The maturity label (**UNCONFIRMED**).
- Whether `targets.openapi` accepts the shared `publish.github` / `publish.release` blocks. [R] lists none
  (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/php.md -->

## PHP target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `php` target did, so stainlex's
[F27](../../02-spec/f27-php.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [PHP] | https://www.stainless.com/docs/sdks/php/ |
| [R] | https://www.stainless.com/docs/reference/config/ (PHP section) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/php-generator-general-availability |
| [AP] | https://github.com/anthropics/anthropic-sdk-php (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (dodopayments-php, anthropic-php READMEs) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2026-01-08** [PHP], [GA].
- Showcase repos: anthropic-sdk-php, stagehand-php, dodopayments-php [PHP].

### Supported runtime versions

- PHP 8.1+ observed in generated READMEs [AP], [raw 02]; the docs and GA post state no minimum [PHP],
  [GA]. Generator default **UNCONFIRMED**.
- HTTP goes through a PSR-18 client; users without one install e.g. Guzzle [AP]. The GA post says the
  HTTP stack is built on PHP-FIG standards [GA]. Use of PSR-17 factories is **UNCONFIRMED**.

### Language-specific API shape

- **Client.** `new Client(apiKey: ...)` with named arguments; namespace root from `package_name` (e.g.
  `Acme\Client`) [R], [AP].
- **Method call shape.** Named arguments on resource methods (`$client->messages->create(maxTokens: ...,
  model: ...)`), or an equivalent params class; typed array shapes are annotated for static analysis
  [AP], [GA]. Per-call options through a `requestOptions:` argument [AP], [raw 02].
- **Models.** Lightweight value objects implementing interfaces such as `ArrayAccess` and `Stringable`,
  with `::with()` style copies; automatic conversion of times and integers [GA], [raw 02].
- **Pagination.** Page objects implement `IteratorAggregate`; a `pagingEachItem()` helper walks items
  [GA], [raw 02].
- **Streaming.** A `stream: true` style request returns an iterator consumed with `foreach`; SSE and JSONL;
  resources clean up automatically [S], [GA].
- **Escape hatches.** Raw and undocumented requests (`client->request`), `extraQueryParams`,
  `extraBodyParams`, `extraHeaders`, and access to the underlying transport [GA], [raw 02].
- **Names.** Types the generator cannot name get a placeholder (`Php/UnnamedType`) [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `php.2025-10-08` | Initial edition; used when the target has no `edition` [PHP] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.php` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.php.package_name` | string (required) | — | Root namespace used inside the library (e.g. `Acme\Client`) |
| `targets.php.composer_package_name` | string | placeholder value [SCH] | Composer/Packagist name, `vendor/package` form |
| `targets.php.composer_repository_url` | string (URL) | — | Schema-only key [SCH]: repository URL used by Composer and Packagist |
| `targets.php.edition` | `php.2025-10-08` \| string | oldest | Target edition |
| `targets.php.readme_title` | string | — | README heading |
| `targets.php.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.php.screencast` | string | — | README screencast URL |
| `targets.php.skip` | boolean | false | Skip this target |
| `targets.php.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.php.publish.packagist` | boolean | — | Publish releases to Packagist |
| `targets.php.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.php.publish.release.branch` | string | — | release-please target branch |
| `targets.php.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.php.options` | empty object | — | Declared but has no documented keys |

`targets.php.publish` itself is optional for PHP, unlike most SDK targets [R].

### Registry and secrets

- **Packagist** [PHP]: set `composer_package_name` first (it must be free on Packagist and follow Composer
  naming); connect a Packagist account to GitHub and submit the production repo, which **must be public**;
  copy the "Safe API Token"; add repository secrets `PACKAGIST_USERNAME` and `PACKAGIST_SAFE_KEY`; the
  Stainless GitHub app (or a Stainless API key) must be available to the repo's Actions.

Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F27 PHP target](../../02-spec/f27-php.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** default PHP floor; PSR-17 use; default timeout; retry defaults in PHP (assumed shared
  contract); full list of `requestOptions` keys.

<!-- source: 03-stainless-reference/targets/python.md -->

## Python target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `python` target did, so stainlex's
[F22](../../02-spec/f22-python.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [PY] | https://www.stainless.com/docs/sdks/python/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Python section, `client_settings.python`, `settings.python`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [CL] | https://www.stainless.com/changelog/products/python |
| [LP] | https://github.com/lithic-com/lithic-python (README, a Stainless-generated SDK) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported** (GA) [PY]. Showcase repos: openai-python, anthropic-sdk-python,
  metronome-python, stagehand-python, composio-base-py [PY].
- Notable changes: uv became the default package manager for new projects on 2025-12-02 (edition
  `python.2025-11-20`); PyPI trusted publishing via OIDC shipped 2026-02-03 [CL].

### Supported runtime versions

- The docs page does not state a minimum Python version [PY]. **UNCONFIRMED** as a generator default.
- Observed in generated SDKs: Python 3.9+ (lithic-python) [LP]; raw 02 saw 3.9–3.10 across customers
  [raw 02].
- `targets.python.options.python_version_range` lets the customer override the supported range [R].
- Dependencies: httpx for HTTP and Pydantic for response models [raw 02], [LP].

### Language-specific API shape

- **Client.** A sync class and an async class (`AsyncX`); options read their environment variable
  (e.g. `LITHIC_API_KEY`); `environment="sandbox"` picks a named environment [LP], [raw 02].
- **Params and responses.** Request params are `TypedDict`s passed as keyword arguments; responses are
  Pydantic models with `to_json()` / `to_dict()` [LP].
- **Enums** are `Literal[...]` types, not `enum.Enum`, so new server values pass through without an SDK
  upgrade [PY].
- **Nullable vs omitted.** Both read as `None`; `model_fields_set` tells them apart. Unknown response
  fields are kept in `model_extra` [LP].
- **Errors.** `APIError` base; `APIConnectionError` (with `APITimeoutError`) and `APIStatusError` with a
  subclass per status (e.g. `NotFoundError`, `RateLimitError`) [LP].
- **Retries and timeouts.** 2 retries by default; default timeout 1 minute; float seconds or an
  `httpx.Timeout`; per-call overrides via `with_options()` [LP].
- **Pagination.** List methods auto-iterate; manual control through `has_next_page()`,
  `next_page_info()`, `get_next_page()` [LP].
- **Streaming.** `stream=True` on the same method, as three `@overload` signatures plus one implementation, in
  both the sync and the async class; the docs show a `.stream(...)` context manager for sync and async iteration
  [S], [raw 02]. Corrected 2026-11-10: this page said "separate streaming methods". The generated code is
  overloads, and the `.stream()` helper seen in anthropic-sdk-python is hand-written
  ([Python output observed, part 2](../python-output-observed-v1-2.md), topic 7).
- **WebSockets** (early access, TypeScript and Python only): `connect()` returns a sync or async context
  manager supporting pull iteration or `@connection.on(...)` handlers with `dispatch_events()`; with
  `event_name_separator` set, nested helpers such as `connection.room.send_message(...)` are generated.
  Needs the `websockets` extra [WS].
- **Raw responses.** `.with_raw_response` (then `.parse()`) and `.with_streaming_response` [LP].
- **Undocumented requests.** `client.get` / `client.post` with `cast_to`; `extra_query`, `extra_body`,
  `extra_headers` on any call [LP].
- **Custom HTTP client.** `http_client=DefaultHttpxClient(...)`; the `[aiohttp]` extra with
  `DefaultAioHttpClient()` for the async client [LP].
- **Connection limits.** `client_settings.python.default_http_limits` (`max_connections`,
  `max_keepalive_connections`, `keepalive_expiry`) sets httpx limits [R].
- **Logging.** `<PREFIX>_LOG=info|debug` [LP].
- **Webhooks.** Verification needs the `[webhooks]` extra (renameable via
  `standardwebhooks_extra_name`) [R], [LP].
- **Platform header.** Python adds `X-Stainless-Async` [C].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change | Opt-out |
|---|---|---|
| `python.2025-10-08` | Initial edition; used when the target has no `edition` [PY] | — |
| `python.2025-11-20` | Default package manager changes from Rye to uv [PY], [CL] | `options.use_uv: false` |

PyPI OIDC publishing requires uv, so it requires `python.2025-11-20` or later (or `use_uv: true`) [PY].
The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.python` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.python.package_name` | string (required) | — | Import name (`from <package_name> import ...`) |
| `targets.python.project_name` | string | `package_name` [PY] | PyPI distribution name (`pip install <project_name>`) |
| `targets.python.edition` | `python.2025-11-20` \| `python.2025-10-08` \| string | oldest | Target edition |
| `targets.python.readme_title` | string | — | README heading |
| `targets.python.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.python.screencast` | string | — | README screencast URL (≤ 10 MB video) |
| `targets.python.skip` | boolean | false | Skip this target |
| `targets.python.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.python.publish.pypi` | boolean \| object (required) | — | Publish to PyPI |
| `targets.python.publish.pypi.auth_method` | `api-token` \| `oidc` | `api-token` | `PYPI_TOKEN` secret or OIDC trusted publishing |
| `targets.python.publish.pypi.release_environment` | string | — | GitHub environment for the publish workflow |
| `targets.python.publish.pypi.package_name` | string | — | Deprecated; use `project_name` (`Python/PyPiPackageNameDeprecated`) [D] |
| `targets.python.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.python.publish.release.branch` | string | — | release-please target branch |
| `targets.python.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.python.options.use_uv` | boolean | per edition: false, then true from `python.2025-11-20` | Use uv instead of Rye |
| `targets.python.options.use_eager_iterables` | boolean | — | Schema-only key [SCH]: generate an eager iterable type so Pydantic validates list items up front instead of consuming them lazily |
| `targets.python.options.python_version_range` | string | `>= 3.9` [SCH] | Required Python range for users |
| `targets.python.options.websockets_extra_name` | string | `websockets` [WS] | Name of the pip extra for WebSocket support |
| `targets.python.options.standardwebhooks_extra_name` | string | `webhooks` | Name of the pip extra for Standard Webhooks support |

Related Python-only keys outside `targets` (documented on the [config reference](../config-reference.md)):
`client_settings.python.default_http_limits.*` and `settings.python.license_classifier` (PyPI license
classifier) [R]. Readme examples may add a Python-only `raw_streaming_response` slot [R].

Diagnostics specific to this target include `Python/PackageNameNotAllowed`,
`Python/RequestParamShadowsDefault`, `Python/PublishingWithoutOIDC`, `Python/DuplicateDeclaration`,
`Python/NameNotAllowed` [D]; see the [diagnostics catalogue](../diagnostics-catalogue.md).

### Registry and secrets

- **PyPI, OIDC (recommended).** Add a (pending) trusted publisher on PyPI for the repo with workflow name
  `publish-pypi.yml`, optionally restricted to the environment in `codeflow.release_environment`; set
  `publish.pypi.auth_method: oidc`. Fails with "no access token" under Rye [PY].
- **PyPI, token.** Repository secret `PYPI_TOKEN` [PY].
- **Preview packages.** Successful builds produced hosted installable Python packages [raw 02]; hosted,
  so no stainlex equivalent beyond local artefacts ([P8](../../01-principles/principles.md)).

Publishing mechanics shared by all targets: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F22 Python target](../../02-spec/f22-python.md); WebSockets in [F14](../../02-spec/f14-streaming-and-websockets.md);
  publishing in [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** the generator's default minimum Python version; strict response validation in Python
  (raw 02 gap); whether the config comment's example extra name `websocket` (singular) or the guide's
  `websockets` is the real default (guide says `websockets`).

<!-- source: 03-stainless-reference/targets/ruby.md -->

## Ruby target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `ruby` target did, so stainlex's
[F26](../../02-spec/f26-ruby.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [RB] | https://www.stainless.com/docs/sdks/ruby/ |
| [R] | https://www.stainless.com/docs/reference/config/ (Ruby section) |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/ruby-general-availability |
| [AR] | https://github.com/anthropics/anthropic-sdk-ruby (README) |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (openai-ruby README) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Fully supported**; general availability announced **2025-05-06** [RB], [GA]. (Raw 02 had this date
  only from a search snippet; the GA entry confirms it.)
- Showcase repos: anthropic-sdk-ruby, increase-ruby, imagekit-ruby, telnyx-ruby [RB].

### Supported runtime versions

- The GA post names Ruby 3 (for RBS and pattern matching) but no minimum [GA]. Observed floors: Ruby
  3.2+ (anthropic-sdk-ruby) [AR], 3.3+ (raw 02) [raw 02]. Generator default **UNCONFIRMED**.
- Dependencies are minimal: the standard library `net/http` plus `connection_pool` [GA].

### Language-specific API shape

- **Client.** `<RootModule>::Client.new(api_key: ...)`; the key defaults to its environment variable;
  root module and client class names are configurable (`package_name`, `options.client_name`) [R], [AR].
- **Method call shape.** Keyword arguments on resource methods, e.g. `client.messages.create(...)`;
  per-call `request_options:` hash [AR], [raw 02].
- **Types.** Sorbet RBI annotations (no `sorbet-runtime` needed), RBS signatures compatible with steep,
  and YARD docs published to Gemdocs [GA].
- **Models.** `BaseModel` data containers that support pattern matching [GA], [raw 02]; enums are symbols
  and stay open to new values [raw 02].
- **Streaming.** SSE and JSONL streams are Ruby Enumerators (`stream.each`) [GA], [S].
- **Uploads and downloads.** Lazy, with `Pathname` support; also `StringIO` and a `FilePart` helper [GA],
  [raw 02].
- **Raw responses.** `last_response` [raw 02].
- **Undocumented requests.** `client.request` [raw 02].
- **Concurrency.** Thread-safe connection pool [raw 02], [GA].
- **Middleware.** Described as planned at GA [GA]; **UNCONFIRMED** whether it shipped.
- **Limits.** Some pagination types were not yet supported (`Ruby/PaginationTypeUnsupported`); only one
  named model per intersection (`Ruby/MultipleNamedModelsInIntersection`); unsupported schema types pass
  through as `Object` (`Ruby/UnimplementedType`); methods shadowing Ruby built-ins are renamed
  (`Ruby/NameShadowedBuiltin`) [D].
- Shared behaviour: [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change |
|---|---|
| `ruby.2025-10-08` | Initial edition; used when the target has no `edition` [RB] |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.ruby` keys

Source for every row: [R], unless stated.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.ruby.gem_name` | string (required) | — | Gem name |
| `targets.ruby.package_name` | string \| null | PascalCase of `gem_name` (`super-acme` → `SuperAcme`) | Root module name |
| `targets.ruby.edition` | `ruby.2025-10-08` \| string | oldest | Target edition |
| `targets.ruby.readme_title` | string | — | README heading |
| `targets.ruby.production_repo` | string \| null | — | Linked production repo, optional `#branch` |
| `targets.ruby.screencast` | string | — | README screencast URL |
| `targets.ruby.skip` | boolean | false | Skip this target |
| `targets.ruby.keep_files` | string[] | — | Paths codegen must not delete |
| `targets.ruby.publish.rubygems` | boolean (required) | — | Publish to RubyGems |
| `targets.ruby.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra GitHub Release files |
| `targets.ruby.publish.release.branch` | string | — | release-please target branch |
| `targets.ruby.publish.release.prerelease` | boolean | — | Mark releases as pre-releases |
| `targets.ruby.options.client_name` | string | `Client` | Client class name |

### Registry and secrets

- **RubyGems.** Create an API key with the push privilege (with MFA set to "UI and gem signin" and the key's
  MFA requirement off), store it as repository secret `GEM_HOST_API_KEY`, set `gem_name` and
  `publish.rubygems: true` [RB].
- YARD docs appear on Gemdocs automatically [GA].

Shared mechanics: [repo and release](../repo-and-release.md).

### Stainlex owner

- [F26 Ruby target](../../02-spec/f26-ruby.md); publishing [F39](../../02-spec/f39-publishing.md).
- Keys: [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  shared runtime: [SDK runtime features](../sdk-runtime-features.md).

### Open items

- **UNCONFIRMED:** default Ruby floor; middleware support; exact retry/timeout defaults in Ruby (assumed
  to follow the shared contract).

<!-- source: 03-stainless-reference/targets/sql.md -->

## SQL target — `targets.sql`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records the Stainless **SQL target**. It generated a
PostgreSQL extension that exposes the customer's REST API as typed SQL functions. The owning stainlex
feature is [F33](../../02-spec/f33-sql-target.md).

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [SQL] | https://www.stainless.com/docs/sdks/sql/ |
| [R] | https://www.stainless.com/docs/reference/config/ (the `targets.sql` entry in the top-level table) |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- **Experimental** [SQL].
- Stainless said it had not been tested exhaustively in production, might lack expected features, and
  could change in breaking ways.
- The first edition is dated `sql.2025-12-08`, so the target dates from around December 2025 [SQL][R].

### Requirements

- **PostgreSQL 14 or later**, with **PL/Python** (`plpython3u`) available. The extension makes its HTTP
  calls from Python running inside the database [SQL].
- PostgreSQL builds compiled from source need `--with-python` [SQL].
- **A `python` target.** The extension depends on the generated Python SDK [SQL].

### What is generated and its shape

**Mapping from API to PostgreSQL** [SQL]

| API concept | PostgreSQL construct |
|---|---|
| Resource | A schema, e.g. `users` |
| Object | A composite type |
| Operation | A SQL function (retrieve, list, create, update, delete) |
| Paginated list | A set-returning function that pages automatically |

**Usage shape**
- Load the extensions: `CREATE EXTENSION plpython3u;`, then `CREATE EXTENSION <extension_name>;` [SQL].
- Set the API key as a database-level setting named `<extension_name>.api_key`. It takes effect in the
  next session [SQL].
- **Call shapes** [SQL]:
  - positional, e.g. a retrieve that takes an ID;
  - named, with `:=`;
  - set-returning lists that are queried with `SELECT * FROM …`.

**Limits**
- PostgreSQL caps function arguments at 100. An operation with more is skipped, with the warning
  `Sql/TooManyFunctionArgs` [D].
- PostgreSQL functions have no HTTP timeout of their own. Stainless advises `statement_timeout` at
  session or database level [SQL].

**Troubleshooting** [SQL]
- `plpython3u` is missing: install the distro's PL/Python package.
- Permission is denied when setting the API key: it needs superuser or `ALTER DATABASE` rights.
- The extension is not found: check `pg_config --sharedir`/extension and the `.control` file, then
  restart the server.

### Editions

| Edition | Change |
|---|---|
| `sql.2025-12-08` | The initial SQL edition, and the default when `edition` is absent [SQL][R] |

See [editions](../editions.md).

### Config keys

All keys are from [R]. `targets.sql` is defined inline in the top-level `targets` table rather than in its
own section. The shared keys `readme_title`, `screencast`, `skip` and `keep_files` are in
[config reference — targets](../config-reference-targets.md).

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.sql.edition` | string | oldest (`sql.2025-12-08`) | Target edition |
| `targets.sql.extension_name` | string (required) | — | The PostgreSQL extension name used in `CREATE EXTENSION`. Must be a valid identifier: lowercase letters, digits and underscores, starting with a letter [SQL] |
| `targets.sql.production_repo` | string \| null | — | Repo the extension is pushed to. `#branch` is optional |
| `targets.sql.publish.pgxn` | boolean (required) | — | Publish to PGXN on release |
| `targets.sql.publish.github.release_assets` | (string \| {name, path})[] | — | Extra files attached to GitHub Releases |
| `targets.sql.publish.release.branch` | string | — | release-please target branch |
| `targets.sql.publish.release.prerelease` | boolean | — | Mark GitHub Releases as pre-releases |
| `targets.sql.options` | object (empty) | — | Reserved. No options are documented |

### Registry and secrets

- **PGXN** (PostgreSQL Extension Network) [SQL]:
  - Merging a release PR tags the version.
  - The extension is then packaged and uploaded to PGXN.
  - Users install it with `pgxn install <extension_name>`.
- The PGXN credentials or secrets the publish workflow needs are **not documented** (**UNCONFIRMED**).
- General release mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F33 — SQL target (Postgres extension)](../../02-spec/f33-sql-target.md).
- It depends on the Python target, [F22](../../02-spec/f22-python.md).
- Keys: [config reference — targets](../config-reference-targets.md).

### Open items

- The PGXN publishing secrets (**UNCONFIRMED**).
- How auth schemes other than a single API key map to database settings (**UNCONFIRMED**).
- How streaming, uploads and webhooks behave in SQL, if they are supported at all (**UNCONFIRMED**).
- Whether the extension pins the Python SDK version it imports (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/terraform.md -->

## Terraform provider target — `targets.terraform`

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively; this page records exactly what the Stainless **Terraform** target
generated and how it was configured, so that [F29](../../02-spec/f29-terraform.md) can reproduce it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [TF] | https://www.stainless.com/docs/terraform/ |
| [R] | https://www.stainless.com/docs/reference/config/ (sections `targets.terraform`, `resources.*`, `resources.*.methods.*`) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [X] | https://www.stainless.com/docs/openapi/extensions/ |
| [D] | https://www.stainless.com/docs/reference/diagnostics/ |
| [GA] | https://www.stainless.com/changelog/terraform-provider-general-availability |

Archive copies are at `https://web.archive.org/web/2026*/<url>`, because the Stainless docs may disappear
with the wind-down.

---

### Maturity

- **Two Stainless sources disagree.** The docs page opens by calling the Terraform generator
  experimental, and it links that word to a changelog entry [TF]. The linked entry, dated 2025-05-06,
  announces that the generator is generally available [GA].
- **Recorded status: GA as of 2025-05-06, with a lingering "experimental" banner in the docs.** The
  changelog is the dated, more specific statement. The banner may simply be stale, but that is
  **UNCONFIRMED**.
- Reference provider named in the docs: `cloudflare/terraform-provider-cloudflare` [TF].

### Requirements

- **The Go target is required.** The provider is built on top of the generated Go SDK, so `targets.go`
  must also be enabled [TF]. The GA changelog adds that Stainless switched the Go SDK on automatically
  if it was missing [GA].
- **Repo naming.** The production repo must be named `terraform-provider-<name>`, which is a Terraform
  Registry rule [TF][R].
- **An API that is close to CRUD.** The fewer configuration overrides are needed, the more each
  resource's create, read and update calls share one request/response shape and field names [TF].
- **Go toolchain.** For local testing, `./scripts/bootstrap` installs Go and the dependencies, and
  `go build` produces `terraform-provider-<name>` [TF]. The minimum Go version is **UNCONFIRMED**; it
  follows `targets.terraform.options.go_language_version` or the Go target's own version.

### What is generated

**Resources and data sources**
- Each enabled Stainless resource can become:
  - a Terraform **resource**;
  - **data sources**: a singular lookup and a list form, the latter paged up to a configurable maximum
    row count [TF][R].
- `targets.terraform.options.infer_all_services: true` turns on every resource and data source the
  generator can infer. The docs say this is set for all new projects. When it is false or absent, nothing
  is generated unless a resource opts in with `resources.*.terraform` [TF].

**CRUD mapping**
- Every method is assigned a Terraform role (`resources.*.methods.*.terraform.method`) [R]:
  - `create` must be a POST;
  - `read` and `list` must be a GET;
  - `update` must be a PUT or PATCH;
  - `delete` must be a DELETE;
  - `upsert` creates or updates, via PUT or PATCH;
  - `skip` excludes the method.
- **Identity** [TF][R]:
  - `id_property` names the request or response property that holds the ID; it is used on create.
  - `id_path_param` names the path parameter that carries the ID; it is used on read, update and delete.
- **Update encoding** (`update_behavior`) [R]:
  - `put` replaces the whole resource.
  - `json_merge_patch` sends only the changed fields.
  - When unset, PATCH endpoints use merge-patch and every other verb uses put.

**Configurability**
- Every attribute is required, optional, computed, or computed-and-optional [TF].
- Inference rules [TF]:
  - Required in the create request body → **required**.
  - Not required → **optional**.
  - Only present in create/update responses, or marked read-only → **computed**.
- The `x-stainless-terraform-configurability` extension overrides the inference [TF][X].

**Timeouts**
- `timeouts` adds a timeout attribute to resources. The block takes a custom attribute name and a default
  in milliseconds or ISO 8601 [R].
- It can be set on the target, on a resource, or per method through `default_timeout`.
- It governs the whole Terraform operation, not the per-request HTTP timeout [R].

**State versions and migrations**
- `resources.*.terraform.version` is the resource's schema version. It applies to resources only, not
  data sources, and is normally bumped by one per breaking schema change [R].
- The state migration itself is a hand-written Go function, kept through custom code [TF].
- The docs give examples of breaking changes: renaming a resource, renaming an attribute, removing an
  attribute [TF].

**Missing delete**
- If a resource has no delete endpoint, `unsupported_delete_behavior` decides whether users see a warning
  (`warning`) or nothing (`no_warning`) [R].
- If that key is unset, the diagnostic `Terraform/UnsupportedDeleteBehaviorUnspecified` fires [D].

**Docs and examples**
- Registry-format docs are written under `./docs/resources` and `./docs/data-sources`, with examples
  under `./examples` [TF].
- `targets.terraform.options.generate_docs` enables tfplugindocs output [R].

**Tests**
- **Acceptance tests are the customer's job.** Stainless recommends at least one per resource and data
  source, written with HashiCorp's acceptance-test framework against real infrastructure [TF].
- They run only when `TF_ACC=1` is set [TF].
- `resources.*.terraform.skip_tests_reason` skips generated tests and records why [R].

**Import**
- Whether generated resources support `terraform import` is **not documented** (**UNCONFIRMED**).

### Editions

| Edition | Change |
|---|---|
| `terraform.2025-10-08` | The initial Terraform edition, and the default when `edition` is absent [TF][R] |

The top-level edition does not cascade into this target. See [editions](../editions.md).

### Config keys

Every key below is documented in [R] unless a note says otherwise. Keys that every target shares
(`readme_title`, `screencast`, `skip`, `keep_files`, `publish.github.release_assets`, `publish.release.*`)
are listed once in [config reference — targets](../config-reference-targets.md).

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.terraform.edition` | string | oldest (`terraform.2025-10-08`) | Target edition |
| `targets.terraform.production_repo` | string \| null (required) | — | Repo the Registry publishes from. Must be named `terraform-provider-<name>` |
| `targets.terraform.provider_name` | string (required) | — | Provider name that users import. Usually one word, prefixed by the org name |
| `targets.terraform.publish.hashicorp_registry` | boolean (required) | — | Release to the Terraform Registry |
| `targets.terraform.options.go_module_path_override` | string | `{host}/{full_name}` of the repo | Custom Go module path |
| `targets.terraform.options.go_sdk_package` | string | — | Go SDK package to depend on |
| `targets.terraform.options.go_sdk_version` | string | — | Go SDK version to depend on |
| `targets.terraform.options.go_language_version` | string | — | Go version to build with |
| `targets.terraform.options.infer_all_services` | boolean | true for new projects; absent means off [TF] | Infer every resource and data source from the config |
| `targets.terraform.options.generate_docs` | boolean | `true` [SCH] | Generate tfplugindocs output |
| `targets.terraform.options.timeouts` | boolean \| object | — | Add a timeout attribute to resources |
| `targets.terraform.options.timeouts.name` | string | `timeouts` [SCH] | Attribute name for the timeout |
| `targets.terraform.options.timeouts.default` | number \| string | — | Default operation timeout, in ms or ISO 8601. Overridable per resource or method |
| `targets.terraform.options.data_source.filtering.find_one_by_property_name` | string | `find_one_by` [SCH] | Attribute for the find-one filter on singular data sources |
| `targets.terraform.options.data_source.response_items.collection_property_name` | string | `items` | Attribute holding the list data source's results |
| `targets.terraform.options.data_source.response_items.default_max_rows` | number | `1000` [SCH] | Rows fetched by default |
| `targets.terraform.options.data_source.response_items.max_rows_property_name` | string | `max_items` [SCH] | Attribute users set to cap the row count |
| `resources.*.terraform` | boolean \| object | — | Turn Terraform on or off for one resource, or configure it |
| `resources.*.terraform.name` | string | derived | Terraform resource name (prefixed by the org name) |
| `resources.*.terraform.resource` | boolean | — | Generate the Terraform resource |
| `resources.*.terraform.data_source` | boolean \| object | — | Generate data sources. Takes the same `filtering` / `response_items` object as the target option |
| `resources.*.terraform.timeouts` | boolean \| object (`name`, `default`) | — | Per-resource timeout attribute. Inherited by subresources |
| `resources.*.terraform.unsupported_delete_behavior` | `warning` \| `no_warning` | — | Behaviour when no delete endpoint exists |
| `resources.*.terraform.skip_tests_reason` | string | — | Skip generated tests, with a reason |
| `resources.*.terraform.version` | integer | — | Schema version used for state upgrades |
| `resources.*.methods.*.terraform.method` | `create` \| `read` \| `list` \| `upsert` \| `update` \| `delete` \| `skip` | inferred from verb and path | Terraform role of the endpoint |
| `resources.*.methods.*.terraform.id_path_param` | string | inferred | Path parameter that carries the resource ID |
| `resources.*.methods.*.terraform.id_property` | string | inferred | Property that represents the ID (path, body or response) |
| `resources.*.methods.*.terraform.update_behavior` | `put` \| `json_merge_patch` | merge-patch for PATCH, put otherwise | Update body encoding |
| `resources.*.methods.*.terraform.default_timeout` | number \| string | — | Whole-operation timeout for this method |

**Doc discrepancy.** The configuration example on [TF] writes `package_name` under `targets.terraform`.
The reference [R] lists `provider_name` and has no `package_name` for this target. Stainlex treats
`provider_name` as canonical; whether `package_name` was also accepted there is **UNCONFIRMED**.

### OpenAPI extensions used by this target

These belong in the spec, not the config. The full catalogue is [OpenAPI extensions](../openapi-extensions.md).

| Extension | Placed on | Value | Effect |
|---|---|---|---|
| x-stainless-terraform-configurability | schema property | `required` \| `optional` \| `computed` \| `computed_optional` | Overrides the inferred configurability [X][TF] |
| x-stainless-collection-type | array property | `list` (default) \| `set` | Renders the attribute as a Terraform list or set [X] |
| x-stainless-terraform-always-send | computed or computed-optional property | boolean | On update, always sends the value; if the user did not set it, the value comes from state [X] |
| x-stainless-skip | schema / parameter | `[terraform]` | Common pattern: hide pagination parameters from Terraform (example under the merge transform) [R] |

### Diagnostics specific to Terraform

There are 14 codes in the `Terraform/` category [D]. Each is listed in the
[diagnostics catalogue](../diagnostics-catalogue.md). In summary:

- Errors cover resources that cannot be inferred, untyped properties, unknown union variants, and
  attribute renderings that are not supported.
- Warnings cover unsupported request, response or query types; missing delete behaviour; naming
  collisions; request/response type mismatches on data sources; and invalid values for the three
  Terraform extensions.
- One note flags attributes that look like pagination parameters.

### Registry and secrets

- **Registry setup** [TF]:
  - Connect the production repo to the Terraform Registry through the HashiCorp GitHub App and its
    webhooks.
  - Generate a PGP key. Only RSA or DSA keys are accepted, not the default ECC type, and the public key
    must be published to a keyserver.
- **Repository secrets** [TF]:
  - `GPG_SIGNING_KEY`: the ASCII-armoured private key.
  - `GPG_SIGNING_PASSWORD`: its passphrase.
- **Release flow** [TF]:
  - Set `targets.terraform.publish.hashicorp_registry: true`.
  - Merging the release PR creates a tag. GoReleaser builds and attaches the artefacts, and the Registry
    then imports the release.
- **Beta releases.** The docs recommend a beta release once error diagnostics are cleared and resources
  are tested [TF].
- The general release mechanics are in [repo and release](../repo-and-release.md).

### Stainlex owner

- Feature: [F29 — Terraform provider target](../../02-spec/f29-terraform.md).
- It depends on the Go target, [F23](../../02-spec/f23-go.md).
- Key paths: [config reference — targets](../config-reference-targets.md) and
  [config reference — resources](../config-reference-resources.md).
- Free in stainlex ([P10](../../01-principles/principles.md)).

### Open items

- Whether the target is GA or experimental: the docs banner contradicts the 2025-05-06 changelog
  (**UNCONFIRMED** which reflects final status).
- `terraform import` support and OpenTofu compatibility (**UNCONFIRMED**, both undocumented).
- Defaults for `generate_docs` (`true`), `timeouts.name` (`timeouts`) and `default_max_rows` (`1000`): resolved from [SCH].
- Whether `package_name` is accepted on `targets.terraform` (**UNCONFIRMED**; the docs example only).
- The minimum Go version for the generated provider (**UNCONFIRMED**).

<!-- source: 03-stainless-reference/targets/typescript.md -->

## TypeScript target

Stainlex is an open-source SDK generator that rebuilds the full functionality of Stainless and reads an
unchanged `stainless.yml` natively. This page records what the Stainless `typescript` target (and the
deprecated `node` target it replaced) did, so stainlex's [F21](../../02-spec/f21-typescript.md) can match it.

**Sources** (all retrieved 2026-10-28):

| Key | URL |
|---|---|
| [TS] | https://www.stainless.com/docs/sdks/typescript/ |
| [R] | https://www.stainless.com/docs/reference/config/ (TypeScript, MCP and Node sections) |
| [SCH] | https://web.archive.org/web/20260517213612/https://app.stainless.com/config.schema.json (config JSON schema, Wayback capture of 2026-05-17; the live URL returns HTTP 522), retrieved 2026-10-28 |
| [E] | https://www.stainless.com/docs/reference/editions/ |
| [C] | https://www.stainless.com/docs/sdks/configure/client/ |
| [S] | https://www.stainless.com/docs/sdks/configure/streaming/ |
| [WS] | https://www.stainless.com/docs/sdks/configure/websockets/ |
| [V] | https://www.stainless.com/docs/design/runtime-request-validation/ |
| [CL] | https://www.stainless.com/changelog/products/typescript |
| [V2] | https://www.stainless.com/changelog/typescript-sdk-generator-v2/ |
| [raw 02] | [raw evidence 02](../../99-method/raw/02-sdk-runtime-and-targets.md) (README survey of openai-node, lithic-node) |

Archive copies are at `https://web.archive.org/web/2026*/<url>`.

---

### Maturity

- Stainless labelled TypeScript **fully supported** [TS].
- The current generator is "v2", released **2025-05-06**. It replaced `node-fetch` with the built-in
  `fetch`, removed every runtime dependency, dropped end-of-life Node versions (Node 16 is no longer
  supported) and made several breaking API changes [CL], [V2].
- The older `node` target is **deprecated** in favour of `typescript` [R]. See
  [the node target](#deprecated-node-target) below.
- Showcase repos named by Stainless: openai-node, anthropic-sdk-typescript, lithic-node,
  modern-treasury-node, turbopuffer-typescript [TS].

### Supported runtime versions

| Runtime | Support per [TS] |
|---|---|
| Node.js | 18+ LTS (Node 20+ recommended for TypeScript projects) |
| Deno | 1.28+ |
| Bun | 1.0+ |
| Cloudflare Workers, Vercel Edge Runtime | supported |
| Nitro | 2.6+ (older versions had export-map problems) |
| Browsers (Chrome, Firefox, Safari, Edge) | only when `options.browser.state` allows it |
| React Native | with polyfills for `URL`, `fetch` (streaming-capable) and `crypto.getRandomValues` |
| Jest | 28+, Node environment only (`jsdom` unsupported) |

- Compiler floor: `target` ES2015 or later, `lib` ES2018 or later, `moduleResolution` `bundler` or
  `NodeNext` [TS].
- Runtime type packages: `@types/node` ≥ 18.18.7, `@types/bun` ≥ 1.2.0, `@cloudflare/workers-types` [TS].
- TypeScript compiler version floor ≥ 4.9 was observed in generated READMEs, not stated by the docs
  [raw 02]. **UNCONFIRMED** as a generator guarantee.

### Language-specific API shape

- **Dependencies.** Zero runtime dependencies; HTTP goes through the platform `fetch` [TS], [V2].
- **Client.** A class constructed with an options object; options declared in `client_settings.opts`
  appear as camelCase constructor fields (e.g. `petStoreVersion`) [C].
- **Models.** Request and response types are type-level constructs (interfaces and discriminated
  unions), never runtime classes. Stainless chose this for bundle size, speed, forward compatibility and
  exhaustive `switch` checking, and because `instanceof` breaks with duplicate package copies [TS].
- **Property names.** JSON property names are kept exactly as the API sends them; there is no
  snake_case-to-camelCase mapping and no plan to add one [TS].
- **No runtime request validation.** Shape is checked by the type system only; value constraints are
  left to the API [V].
- **Streaming.** A method whose `streaming.param_discriminator` is set gets a `stream: true` overload; the
  result is async-iterable (`for await`) and also emits events such as `chunk` [S], [raw 02].
- **WebSockets** (early access, TypeScript and Python only). Generates a per-resource WebSocket class
  with an event-emitter API and typed `send`; separate Node (needs the `ws` package) and browser entry
  points. A browser client is generated only when the auth scheme works without custom headers [WS].
- **Raw responses.** `.asResponse()` and `.withResponse()` [raw 02].
- **Undocumented requests.** Generic `client.get` / `client.post` verbs [raw 02].
- **Custom HTTP client.** `fetch` and `fetchOptions` client options (proxies via undici, Bun or Deno)
  [raw 02].
- **Logging.** A `logLevel` option, a `<PREFIX>_LOG` environment variable and a pluggable logger (e.g.
  pino); auth headers are redacted at debug level [raw 02].
- **File uploads.** `toFile`, `File`, fetch `Response` and Node `ReadStream` are accepted [C], [raw 02].
- **Browser guard.** With `browser.state: dangerous_allow`, users must pass `dangerouslyAllowBrowser:
  true` [TS].
- **Tree shaking** (`options.enable_treeshaking: true`): the package ships both ESM (`.mjs`) and CJS
  output, a lightweight base class per resource, and a `tree-shakable` entry point exporting
  `createClient(...).withResources({...})` so bundlers can drop unused resources [TS].
  **Correction, 2026-11-12 (M5c task 507):** the pinned believe-typescript SDK has no `withResources`; the call is
  `createClient({ resources: [Characters, BaseLogo] })` (believe-typescript `src/tree-shakable.ts:29-31@e335bef`,
  [F21 status note](../../02-spec/f21-typescript-status.md)).
- **MCP server.** `options.mcp_server` adds a `packages/mcp-server` subpackage; see [MCP server](mcp.md) [R].
- Shared behaviour (retries, timeouts, errors, pagination, headers) is documented once in
  [SDK runtime features](../sdk-runtime-features.md).

### Editions

| Edition | Change | Opt-out |
|---|---|---|
| `typescript.2025-10-08` | Initial edition; used when the target has no `edition` [TS] | — |
| `typescript.2025-10-10` | Default package manager changes from yarn to pnpm [TS] | `options.package_manager: yarn` |

The top-level `edition` does not cascade into this target [E]. See [editions](../editions.md).

### `targets.typescript` keys

Source for every row: [R], unless stated. "—" means no default is documented.

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.typescript.package_name` | string (required) | — | Import name and `package.json` name |
| `targets.typescript.edition` | `typescript.2025-10-10` \| `typescript.2025-10-08` \| string | oldest (`typescript.2025-10-08`) [E] | Target edition |
| `targets.typescript.readme_title` | string | — | README heading, rendered as `<Title> API Library` |
| `targets.typescript.production_repo` | string \| null | — | Linked production repo `org/repo`, optional `#branch` (default branch `main`) |
| `targets.typescript.screencast` | string | — | URL of an .mp4/.webm/.mov under 10 MB shown in the README |
| `targets.typescript.skip` | boolean | false | Skip generating this target |
| `targets.typescript.keep_files` | string[] | — | Repo-relative paths codegen must not delete |
| `targets.typescript.publish.npm` | boolean \| object (required) | — | Publish to npm |
| `targets.typescript.publish.npm.auth_method` | `access-token` \| `oidc` | `access-token` | npm auth: `NPM_TOKEN` secret or OIDC trusted publishing |
| `targets.typescript.publish.npm.release_environment` | string | — | GitHub environment for the npm publish workflow |
| `targets.typescript.publish.jsr` | boolean \| object | — | Publish to JSR |
| `targets.typescript.publish.jsr.package_name` | string (required in object form) | — | JSR package name, e.g. `@scope/name` |
| `targets.typescript.publish.jsr.use_access_token` | boolean | false (OIDC) | Use a `JSR_TOKEN` access token instead of GitHub OIDC |
| `targets.typescript.publish.jsr.release_environment` | string | — | GitHub environment for the JSR publish workflow |
| `targets.typescript.publish.github.release_assets` | (string \| {`name`, `path`})[] | — | Extra files uploaded to the GitHub Release after publishing |
| `targets.typescript.publish.release.branch` | string | — | Branch release-please targets for release PRs and the changelog |
| `targets.typescript.publish.release.prerelease` | boolean | — | Mark GitHub Releases as pre-releases |
| `targets.typescript.options.mcp_server` | boolean \| object | — | Generate the MCP server subpackage; subkeys on [MCP server](mcp.md) |
| `targets.typescript.options.browser.state` | `allow` \| `disallow` \| `dangerous_allow` | `disallow` for most SDKs per [TS]; the schema default is `allow` [SCH] (conflict, UNCONFIRMED which applied) | Whether the SDK runs in a browser |
| `targets.typescript.options.browser.message` | string | — | Error message thrown when browser use is blocked |
| `targets.typescript.options.browser.headers` | map string→string | — | Headers sent on requests made from a browser |
| `targets.typescript.options.node_migration.previous_version` | string | — | Version quoted in the generated node→typescript `MIGRATION.md` |
| `targets.typescript.options.node_migration.migrated_version` | string | — | New version quoted in that guide |
| `targets.typescript.options.enable_treeshaking` | boolean | — (off) | Emit tree-shakable output |
| `targets.typescript.options.package_manager` | `pnpm` \| `yarn` | per edition: yarn, then pnpm from `typescript.2025-10-10` [TS] | Package manager for install and build |

Notes:
- The TypeScript docs page also lists `npm` as a `package_manager` value in a comment, while the config
  reference enum allows only `pnpm` and `yarn` [TS], [R]. **UNCONFIRMED** whether `npm` was accepted.
- `TypeScript/NpmPackageNameNotValid` (error) rejects invalid npm names, and
  `TypeScript/PublishingWithoutOIDC` (warning) flags token-based publishing; see the
  [diagnostics catalogue](../diagnostics-catalogue.md).

### Deprecated `node` target

`targets.node` used the pre-v2 generator (`node-fetch`) [R], [TS]. Its keys were the shared ones
(`readme_title`, `production_repo`, `screencast`, `skip`, `keep_files`, `publish.github.release_assets`,
`publish.release.*`), plus [R]:

| Key | Type | Default | Meaning |
|---|---|---|---|
| `targets.node.edition` | `node.2025-10-08` \| string | oldest | Target edition |
| `targets.node.package_name` | string (required) | — | Import and `package.json` name |
| `targets.node.publish.npm` | boolean (required) | — | Publish to npm (no object form, no OIDC) |
| `targets.node.publish.jsr` | boolean \| object | — | Same shape as the TypeScript JSR object |
| `targets.node.options.mcp_server` | boolean \| object | — | MCP subpackage |
| `targets.node.options.browser.state` / `.message` / `.headers` | as TypeScript | — | Browser guard |

**Migration path** documented by Stainless [TS]: resolve any open conflict PR; add a `typescript` target
with the same `package_name`, `production_repo: null`, `publish.npm: false` and `node_migration`
versions; build and review the generated `MIGRATION.md` in the new staging repo; then point the
`typescript` target at the production repo, enable npm publishing and remove `node` (never build with both
targets on the same `production_repo`). The release PR then carries a major bump if the SDK is past 1.0.

### Registry and secrets

- **npm, OIDC (recommended).** npm only allows trusted publishing on an existing package, so the first
  release is published by hand from `dist/`. Then a GitHub Actions trusted publisher is added on npm with
  workflow file `publish-npm.yml`, optionally restricted to the environment named in
  `codeflow.release_environment`, and `publish.npm.auth_method: oidc` is set [TS]. OIDC support shipped
  2026-01-05 [CL].
- **npm, token.** Secret `NPM_TOKEN` (classic Automation token, or a granular token with read/write; granular
  tokens expire after 90 days). Scoped packages need a granular token for the right org, and 2FA-on-publish
  must be off [TS].
- **JSR.** Default is GitHub OIDC: link the repo to the JSR package and allow unrestricted publishing so
  the Stainless app can publish. Alternative: secret `JSR_TOKEN` with `use_access_token: true` [TS].
- **Preview packages.** Any TypeScript build was installable from a `pkg.stainless.com` URL keyed by repo
  and git SHA (from 2025-04-24) [CL]. This was hosted and has no stainlex equivalent beyond local tarballs
  ([P8](../../01-principles/principles.md)).

Publishing mechanics shared by all targets: [repo and release](../repo-and-release.md).

### Stainlex owner

- Target: [F21 TypeScript target](../../02-spec/f21-typescript.md); MCP option: [F31](../../02-spec/f31-mcp-server.md).
- Shared runtime: [SDK runtime features](../sdk-runtime-features.md); keys:
  [config reference — targets](../config-reference-targets.md); editions: [editions](../editions.md);
  publishing: [repo and release](../repo-and-release.md), [F39](../../02-spec/f39-publishing.md).

### Open items

- **UNCONFIRMED:** whether `package_manager: npm` was valid; the TypeScript compiler floor (4.9 observed
  only); exact `defaultHeaders` / `defaultQuery` client options (raw 02 gap).
- **Observed output.** The TypeScript shapes seen in public Stainless SDKs are on their own page,
  [TypeScript output observed](../typescript-output-observed.md). It covers enum widening, nested names,
  index signatures, empty objects, `allOf`, mixed-location requests, schemaless responses, page classes and
  auth headers, as researched on 2026-11-02.

**Status note, 2026-11-06 (M2a step 0).** The open item "exact `defaultHeaders` / `defaultQuery` client options"
is **resolved**: Anthropic's TypeScript SDK 0.85.0 has both as public client options
([evidence row 10](../typescript-output-observed.md#m2a-runtime-evidence-2026-11-06)). The other items above
stay open.

