---
title: Raw 13 — Release tooling facts (npm, release-please, Docker, GHCR, trivy)
round: release
date: 2026-12-13
---

# Raw 13 — Release tooling facts (2026-12-13)

Task 1140 of release 0.1 (spike, approved by D-14): read-only fetches of the official documentation pages for the
tools the release workflow and the launch runbook rely on. Every URL below was retrieved on **2026-12-13**. Every claim
is paraphrased from the cited official page. Where the page is silent the item is **UNCONFIRMED**, with the fallback
that then applies. Nothing was logged into, published, pushed or created. This page is immutable once committed;
corrections go in a new raw file.

Items (a) to (f) are the open items of the task brief.

---

## (a) Trusted-publisher lapse, and the publish permission

Source: [npm trusted publishers](https://docs.npmjs.com/trusted-publishers) and
[`npm trust`](https://docs.npmjs.com/cli/v11/commands/npm-trust), both retrieved 2026-12-13.

- **Lapse: VERIFIED, with a narrower meaning than R-20 assumed.** The page says a new trusted-publisher configuration
  must complete its **first successful publish within 2 days**. If it does not, the configuration expires and can no
  longer be used or edited. The cure is to delete it, create a new one and publish within 2 days. The page does **not**
  say that a configuration that has already published lapses after 2 days without a later OIDC publish. That broader
  reading is **UNCONFIRMED**.
- **Publish permission: VERIFIED.** It is explicit. `npm trust github|gitlab|circleci` needs at least one of
  `--allow-publish` (the trusted publisher may run `npm publish`) and `--allow-stage-publish` (alias
  `--allow-staged-publish`, may run `npm stage`). Both may be set. The web form equivalent is the "Allowed actions"
  field, where staged publish is always allowed and direct `npm publish` is a choice. Configurations created after
  2026-09-03 default to allowing staged publish only (per the trusted-publishers page).
- **Related facts from the same pages:** one trust configuration per package (revoke with
  `npm trust revoke --id <id>` after `npm trust list`); with the repository flag omitted, `npm trust` falls back to
  `repository.url` in `package.json`; `npm stage list|view|approve|reject` need interactive authentication and cannot use
  OIDC; dist-tag changes need a separate "Allow npm dist-tag" permission.
- **Fallback that applies:** the runbook must grant direct publish explicitly (`--allow-publish`). New configurations
  allow staged publishing automatically, and direct publishing is an opt-in. The runbook still treats the ongoing lapse as possibly real and publishes 0.1.1 inside 2 days (1178),
  which is also the safe action for the verified first-publish window.

## (b) Granular token scope and "Bypass two-factor authentication"

Source: [Creating and viewing access tokens](https://docs.npmjs.com/creating-and-viewing-access-tokens) and
[About access tokens](https://docs.npmjs.com/about-access-tokens), retrieved 2026-12-13.

- **Scope selection: VERIFIED.** A granular token can be limited to selected packages and scopes, up to 50 packages,
  50 scopes, or 50 combined. A token never exceeds its owner's permissions.
- **Organisation permission is not publish: VERIFIED.** The separate "Organizations" access (up to 50 orgs) only lets
  the token manage org settings and teams or users. The page says it does not give the right to publish packages the
  org manages.
- **Whether a scope-limited token covers a package created later by that publish: UNCONFIRMED.** Neither page says
  whether package or scope access extends to packages created after the token.
- **"Bypass two-factor authentication": VERIFIED.** A checkbox, off by default, only for tokens with write access. When
  on, it overrides account-level and package-level 2FA for publishing. The page warns not to set it where a package or
  org enforces 2FA fully. From August 2026 it no longer applies to account-identity or governance actions. **Direct
  publishing with such tokens is being deprecated, scheduled for removal in January 2027**, and the page recommends
  stage-only tokens or trusted publishing.
- **Fallback that applies:** 1174 creates the token after checking that npmjs.com's token form offers the org scope,
  else stops and asks. The January 2027 deprecation is a new risk to record: a bypass-2FA token is a short-lived
  bootstrap path only.

## (c) release-please options

Sources, retrieved 2026-12-13:
[manifest releaser](https://github.com/googleapis/release-please/blob/main/docs/manifest-releaser.md) and
[customizing](https://github.com/googleapis/release-please/blob/main/docs/customizing.md).

| Option | Result | What the docs say |
|---|---|---|
| `draft` | VERIFIED | Releases created by the manifest releaser are created as draft GitHub Releases, to be published later. Default `false`. (Separate from `draft-pull-request`, which opens the release PR as a draft.) |
| `force-tag-creation` | VERIFIED | Forces the git tag to be created, which matters mainly with `draft`, because GitHub creates no tag for a draft release until it is published. Absence means `false`. |
| `include-component-in-tag` | VERIFIED (default UNCONFIRMED) | Setting `false` makes the tag `v<release-version>` with no component name. The page states no default. |
| `bump-minor-pre-major` | VERIFIED | A breaking change bumps the minor only while the version is below 1.0.0. Default `false`. |
| `release-as` | VERIFIED | Forces the next version, ignoring conventional commits. The config comment says that once the release PR is merged, remove it or raise it, or later runs keep using it. |
| `extra-files` | VERIFIED | A comma-separated list on the CLI (`--extra-files`) or the `extra-files` manifest option. The generic updater reads inline markers `x-release-please-version` (also `-major`, `-minor`, `-patch`), replacing the value on that line only, and block markers `x-release-please-start-version` ... `x-release-please-end`. To force the generic updater the entry must use `type: "generic"`. |
| `simple` type | PARTLY | The strategy table describes `simple` as a repo with a `version.txt` and a `CHANGELOG.md`. Whether `simple` can run **without** `version.txt` is **UNCONFIRMED**; no page says so. |

- **Fallback that applies:** `version.txt` stays (1145's resolution). Set `include-component-in-tag` explicitly rather
  than rely on a default.

## (d) Classic Docker store, attestations and `--load`

Source: [Docker build attestations](https://docs.docker.com/build/metadata/attestations/), retrieved 2026-12-13.
Also read, and silent on the point: [SBOM attestations](https://docs.docker.com/build/metadata/attestations/sbom/),
[image and registry exporters](https://docs.docker.com/build/exporters/image-registry/) and
[multi-platform builds](https://docs.docker.com/build/building/multi-platform/).

- **VERIFIED.** Attestations attach to an image index, which the **classic image store cannot hold**. With the `docker`
  driver the build fails with an "Attestation is not supported for the docker driver" error. Enabling the containerd
  image store lifts that for the `docker` driver.
- The `docker-container`, `kubernetes` and `remote` drivers support attestations whatever the daemon's store is, and
  `--push` keeps them in the registry. Adding `--load` brings the containerd-image-store requirement back.
- The `local` and `tar` exporters write attestations as JSON files in the export root, not into a manifest.
- To avoid changing store or driver, pass `--provenance=false --sbom=false`.
- Multi-platform builds likewise need a store that supports manifest lists; Engine 29.0+ and Docker Desktop use the
  containerd store by default (multi-platform page).
- **Fallback that applies:** none needed. The release build pushes with a `docker-container` builder (no `--load`), so
  `--sbom=true --provenance=mode=max` works. A local smoke build with `--load` must either drop both flags or run on a
  containerd-store daemon.

## (e) GHCR default visibility and "Change visibility"

Source: [Configuring a package's access control and visibility](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility),
retrieved 2026-12-13.

- **VERIFIED.** A package published to a personal account starts **private**, visible only to its owner.
- Change it from the package page: Package settings (gear), "Danger Zone", "Change visibility", choose Public or
  Private, type the package name to confirm.
- **Making a package public is permanent.** The page says it cannot be made private again.
- **Fallback that applies:** none needed. The runbook (R-17) makes visibility a manual, confirmed step after the first
  push, to be done only when the maintainer is ready to go public, since it cannot be undone.

## (f) trivy exit code and severity flags

Source: [`trivy image` CLI reference](https://trivy.dev/latest/docs/references/configuration/cli/trivy_image/) and
[filtering](https://trivy.dev/latest/docs/configuration/filtering/), retrieved 2026-12-13.

- `--exit-code <int>`: **VERIFIED** as the exit code to use when any security issue is found. The page states no
  default. That the default is 0 is **UNCONFIRMED** here (widely known, not on these pages).
- `--severity` / `-s`: **VERIFIED.** Comma-separated, values `UNKNOWN`, `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`; the default
  is all five. It filters what is displayed.
- `--ignore-unfixed`: **VERIFIED.** Shows only vulnerabilities that have a fix; it is shorthand for
  `--ignore-status affected,will_not_fix,fix_deferred,end_of_life`.
- `--exit-on-eol <int>`: **VERIFIED** as the exit code when the OS is end of life; no default stated.
- Whether `--exit-code` counts only the severities selected by `--severity`: **UNCONFIRMED**; the reporting page does
  not say.
- **Fallback that applies:** the workflow passes `--exit-code 1 --severity HIGH,CRITICAL --ignore-unfixed` explicitly
  (no reliance on defaults) and the gate's behaviour is proved once by a run on a known-vulnerable image before it is
  trusted.

---

## Summary

| Item | Status |
|---|---|
| (a) | Publish permission VERIFIED (explicit, `--allow-publish`). Lapse VERIFIED only for the first publish within 2 days; ongoing lapse UNCONFIRMED |
| (b) | Bypass 2FA VERIFIED (with a January 2027 deprecation of direct publish by such tokens). Coverage of a later-created package UNCONFIRMED |
| (c) | `draft`, `force-tag-creation`, `include-component-in-tag` VERIFIED; `simple` without `version.txt` UNCONFIRMED |
| (d) | VERIFIED |
| (e) | VERIFIED |
| (f) | Flags VERIFIED; default exit code and severity-scoped exit UNCONFIRMED |
