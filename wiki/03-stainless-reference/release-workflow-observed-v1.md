---
title: Release and publish workflows observed in public Stainless SDKs (v1)
sources:
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/anthropics/anthropic-sdk-typescript/tree/43686025cc44432f41a957a7738484a9c492d5e1
  - https://github.com/anthropics/anthropic-sdk-go/tree/80df704eaf3b37a240e52bd22a46096637c6e2d7
  - https://github.com/isaacus-dev/isaacus-python/tree/12b6674c5e050a83614c4f50fd0a6f848747aa94
  - https://github.com/isaacus-dev/isaacus-typescript/tree/3c85fd30eb6909ad0a123dbf2276191e25c9cdaf
  - https://github.com/knocklabs/knock-go/tree/4b86a0d68f0ac65c1b1ccca2cca5b4893ee572ac
  - https://github.com/kernel/hypeman-go/tree/8dd4897f39b16acbdbbfe1d72bfcd15a467719c8
  - https://github.com/kernel/hypeman-ts/tree/22f83f9dc277e42fbe309c3672d4c621ec8bc069
retrieved: 2026-11-11
---

# Release and publish workflows observed in public Stainless SDKs (v1)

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

## 1. Provenance of each file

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

## 2. The release-please state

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

## 3. The release pull request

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

## 4. Tags, GitHub releases and the changelog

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

## 5. The workflows

Five file names appear. Which repos have which:

| Workflow | an-py | an-ts | an-go | is-py | is-ts | kn-go | hy-go | hy-ts |
|---|---|---|---|---|---|---|---|---|
| `create-releases.yml` | yes | yes | yes | no | no | no | no | no |
| `publish-pypi.yml` | yes | - | - | yes | - | - | - | - |
| `publish-npm.yml` | - | yes | - | - | yes | - | - | yes |
| `release-doctor.yml` | yes | yes | no | yes | yes | no | no | yes |

Go has no publish workflow and no doctor in any of the three repos (the tag is the publication, as F39 says).
Only the three Anthropic repos have `create-releases.yml`.

### 5.1 `create-releases.yml` (an-py, an-ts, an-go)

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

### 5.2 `publish-pypi.yml` and `publish-npm.yml`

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

### 5.3 `bin/publish-pypi`

Python, three lines of action: make a `dist` folder, build, publish with the token. Two toolchains:
`uv build` then `uv publish --token=$PYPI_TOKEN`, with `rm -rf dist` first (`an-py bin/publish-pypi:3-7@40155da`);
`rye build --clean` then `rye publish --yes --token=$PYPI_TOKEN` (`is-py bin/publish-pypi:3-6@12b6674`). Strict
mode `set -eux`. The toolchain follows the repo's package manager (`uv` since `df679ca`, 2025-06-02, a refactor from
Rye in `an-py`), consistent with F39's "edition or `use_uv`" note.

### 5.4 `bin/publish-npm`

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

### 5.5 `release-doctor.yml` and `bin/check-release-environment`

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

## 6. Action references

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

## 7. What this means for stainlex (input to M6b)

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

## 8. UNCONFIRMED: no Stainless-origin evidence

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

## 9. Gaps in the pin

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
