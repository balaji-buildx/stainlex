---
id: F38
title: Versioning, changelog and release PRs
status: specified
area: workflow
phase: 2
depends_on: [F4, F37, F41, F42]
stainless_keys: [codeflow, codeflow.reviewers, "targets.*.publish.release.branch", "targets.*.publish.release.prerelease"]
---

# F38 — Versioning, changelog and release PRs

**Area: workflow · Phase 2 · Stainless parity: full · Advanced release management free in stainlex (P10)**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature turns the commit history of each SDK repo into **versions and releases**. Commits
follow Conventional Commits; a release pull request stays open from the integrated branch to the release
branch with the next version and changelog; merging it tags a release, which triggers publishing
([F39](f39-publishing.md)). SDK owners review and merge; nothing is released without that merge.

**Must do**
- **Release PR.** While `next` has unreleased commits, keep one PR open from `next` to the release branch,
  titled `release: X.Y.Z` with the computed version and the changelog in its body
  ([publish docs](https://www.stainless.com/docs/sdks/publish/)). The release branch is
  `targets.<lang>.publish.release.branch`, else the `#branch` of `production_repo`, else `main`.
  `codeflow.reviewers` are requested on it.
- **Version rules** (Conventional Commits): `feat` bumps minor; `fix` and `docs` bump patch; a breaking
  change (`!` or a `BREAKING CHANGE` footer) bumps major, but only from `1.0.0`; before that it bumps minor.
  A breaking change found by [F41](f41-breaking-change-detection.md) is marked breaking even if the
  commit message is not.
- **Overrides.** Editing the release PR's title to another version, including a pre-release such as
  `2.0.0-beta.1`, releases that version.
- **First version and maturity.** A new SDK starts at `0.1.0-alpha.1`. Stainless recommended staying
  alpha while diagnostics show Errors, `0.0.x` while Warnings remain, `0.x` while unacknowledged Notes
  remain, and `1.0.0` once clean; `stainlex release status` reports where an SDK stands on that ladder.
- **Pre-releases.** `targets.<lang>.publish.release.prerelease: true` marks the GitHub release as a
  pre-release.
- **Changelog.** `CHANGELOG.md`, grouped by type: Features, Bug Fixes, Performance Improvements, Reverts,
  Chores, Documentation, Styles, Refactors, Build System; `test` and `ci` hidden, as in Stainless's
  release-please configuration ([lithic-node](https://github.com/lithic-com/lithic-node)).
- **release-please compatibility.** Stainless ran release-please. Stainlex reads and writes the same
  `release-please-config.json` and `.release-please-manifest.json`, and uses the same `release-please--*`
  branch naming, so an adopted repo's release state carries over without a reset
  ([repo adoption](../04-migration/repo-adoption.md)). Whether stainlex embeds release-please or
  reimplements its rules is an implementation choice ([architecture v2](../07-implementation/architecture-v2.md)).
- **Tags.** `vX.Y.Z` (with the `v`, which Go requires) on the release commit, then a forge release whose
  notes are the changelog section.
- **CI identity.** The release must be created with a token that triggers the publish workflows. A
  release created with GitHub's default `GITHUB_TOKEN` does not trigger other workflows, so the user
  supplies a GitHub App token or a personal token (observed in a customer's post-wind-down pipeline,
  [raw 06 §20](../99-method/raw/06-spec-targets-workflow-research.md)).
- **Commit messages for generated changes.** Stainless's default was `feat(api): api update`. Stainlex
  writes a deterministic message derived from the SDK model diff (for example listing added and removed
  methods), and the user can edit it in the preview PR ([F40](f40-preview-builds-and-ci.md)).

**Stainless behaviour honoured**
- Release PR, version rules, overrides, first version and maturity ladder: [publish docs](https://www.stainless.com/docs/sdks/publish/).
- `codeflow`, `codeflow.reviewers`, `publish.release.branch`, `publish.release.prerelease`:
  [config reference](https://www.stainless.com/docs/reference/config/). Other `codeflow` keys are owned by
  [F34](f34-readme-and-repo-scaffolding.md) (`code_owners`), [F39](f39-publishing.md)
  (`release_environment`, `publish_packages`) and [F41](f41-breaking-change-detection.md)
  (`detect_breaking_changes`).
- **AI commit messages** were an organisation setting with no config key
  ([AI commit messages](https://www.stainless.com/docs/sdks/test/ai-commit-messages/)). Stainlex computes
  messages deterministically from the SDK model diff; LLM wording is only available through the optional assist
  plugin ([D13](../06-decisions/decision-log.md)).
- **Advanced release management** (prepared messages, annotated release PRs, publish after approval) was
  Enterprise-only and had no config keys ([advanced release management](https://www.stainless.com/docs/enterprise/advanced-release-management/)).
  Its useful part, annotating the release PR with detected breaking changes, is included here free
  ([P10](../01-principles/principles.md)).
- **Generator pinning** had no config key either; it is handled by editions and the generator version
  recorded in `.stats.yml` ([F3](f03-editions.md)).
- References: [repo and release](../03-stainless-reference/repo-and-release.md),
  [key mapping — config](../04-migration/key-mapping-config.md).

**Out of scope**
- Publishing to registries ([F39](f39-publishing.md)).

**Evidence**
- https://www.stainless.com/docs/sdks/publish/, retrieved 2026-10-28.
- https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- https://www.stainless.com/docs/sdks/test/ai-commit-messages/, retrieved 2026-10-28.
- https://www.stainless.com/docs/enterprise/advanced-release-management/, retrieved 2026-10-28.
- https://github.com/lithic-com/lithic-node (`release-please-config.json`, tag v0.143.0), retrieved 2026-10-28.
- Notes: [raw 06 §15](../99-method/raw/06-spec-targets-workflow-research.md),
  [raw 03 §4](../99-method/raw/03-platform-and-workflow.md).

**Acceptance**
1. On an SDK at `0.4.2`, merging a `feat` and a `fix` into `next` opens a PR titled `release: 0.5.0`; at
   `1.4.2` a commit with `!` produces `release: 2.0.0`, while at `0.4.2` it produces `release: 0.5.0`.
2. Renaming the PR to `release: 0.5.0-beta.1` and merging tags `v0.5.0-beta.1`.
3. An adopted repo whose manifest says `3.2.1` continues at `3.2.2` or `3.3.0`, never at `0.1.0-alpha.1`.
4. The changelog lists features and fixes and omits `test` and `ci` commits.
5. A breaking change reported by F41 on a `fix` commit makes the next version a major bump from `1.0.0`.

---

**Depends on:** [F4](f04-diagnostics.md), [F37](f37-custom-code-preservation.md),
[F41](f41-breaking-change-detection.md), [F42](f42-stainlex-cli.md)
**Applies:** [P2, P3, P8, P10](../01-principles/principles.md) · **Catalogue:** [all features](index.md)

---

## Update, 2026-11-11: observed release state

The release-please config fields, the release PR branch and title, tags, changelog shape and release creator are recorded with file, line and commit in [release and publish workflows observed](../03-stainless-reference/release-workflow-observed-v1.md) (task 551), retrieved 2026-11-11. The text above is left as written. Two points differ from it: the observed release PR head branch is `release-please--branches--main--changes--next`, and at the pinned commits review assignment is by `.github/CODEOWNERS` (read at the pinned commit but not hash-checked), not a `reviewers` field in the config. The mapping from `codeflow.reviewers` to either is UNCONFIRMED.
