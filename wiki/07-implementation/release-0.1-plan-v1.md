---
title: Release 0.1 plan (v1): the first public release of stainlex, the npm CLI and the monitor image
version: 1
status: draft awaiting the maintainer's approval (2026-12-13)
---

# Release 0.1 plan

The first public release of stainlex. It ships the CLI to npm as **`@stainlex/cli`** and the monitor as a Docker
image on **GHCR**, and it closes task 992 ("release preparation per U-1, only on the user's say-so").

**What 0.1.0 is.** Everything built so far, released for the first time:
- **the SDK generator:** TypeScript, Python and Go from an unchanged `stainless.yml`, plus `migrate`, `adopt` and the
  repo workflow;
- **`stainlex monitor` (F48):** checks as files, Slack, the Runscope import, `generate`, the daemon, and the
  serverless runners.

Phase 3 (MCP servers, the generated CLI) comes in later versions.

## Decisions taken (maintainer, 2026-12-13)

| # | Decision | Ruling |
|---|---|---|
| R-1 | npm package shape | **One bundled `@stainlex/cli`.** All 20 workspace packages are bundled into one package with pinned dependencies, as `apps/action` is built today |
| R-2 | Deno for scripted checks | A **`stainlex monitor setup`** command downloads the pinned Deno and script libraries, checked against their sha256, into the user's cache. It runs only when asked, with no telemetry. The image ships them preinstalled |
| R-3 | First version and channel | **`0.1.0` on npm `latest`**, so `npx @stainlex/cli …` works as the website shows. Before 1.0 a breaking change bumps the minor version |
| R-4 | Image registry | **GHCR**: `ghcr.io/balaji-buildx/stainlex-monitor` (U-1(a)) |
| R-5 | Obfuscation (BLA and similar) | **Not used.** Stainlex is AGPL and its source is public. Obfuscated output would look like a supply-chain attack, break user debugging and go against shipping readable source. Trust comes from provenance and signatures instead (R7) |
| R-6 | npm orgs | The maintainer owns the npm orgs **`stainlex`** and **`getstainlex`** (created 2026-12-13). `@getstainlex` is held in reserve |
| R-7 | The public name | **"stainlex" is final**, closing D10. Before launch, a quick trademark search (USPTO, EUIPO, the Indian IP office) is run and its result recorded. It blocks only if it finds a conflict |
| R-8 | Prism's analytics dependency | **Bundle Prism into the CLI**, so `@scarf/scarf` is never installed (P8). If Prism won't bundle cleanly, fall back to keeping it and setting `SCARF_ANALYTICS=false` where it's spawned, with a README note |
| R-9 | Changelog and versions | **release-please** from Conventional Commits. A standing release PR holds the next version and `CHANGELOG.md`; merging it tags the release |
| R-10 | Supply-chain signing | **Full for 0.1.0:** npm provenance; the GHCR image with SBOM, build provenance and a keyless cosign signature; `SHA256SUMS` on the GitHub Release |
| R-11 | OS gate | Linux CI (full CI plus the tarball test) in the release workflow. Windows is checked locally through the pre-push gate, and macOS by hand at launch |
| R-12 | Image architectures | **amd64 only for 0.1.0**, documented (Apple silicon runs it under emulation). arm64 at 0.2, once a pinned linux-arm64 Deno joins the seed |
| R-13 | Image healthcheck | Healthy while the daemon's state file is fresh: written within 2 × its shortest schedule, and at least every 5 minutes. Read-only, with no API call |
| R-14 | Fixes in 0.1.0 | Fix the garbled `matchesSchema` failure line in the CLI. On the website: use the six open-source tools' repo-hosted logos (Hurl, Gatus, Step CI, openstatus, OpenAPI Generator, Hey API), each after checking its repo licence covers the logo; keep Cloudflare's company logo for Cloudflare Forge |
| R-15 | Release order | **Draft first, published last.** release-please runs with `draft: true`, `force-tag-creation: true` and `include-component-in-tag: false`, so the tag is plain `v0.1.0` and the Release starts as a draft. The release workflow un-drafts it only after the npm and image jobs succeed (ruled 2026-12-13) |
| R-16 | Version bumps before 1.0 | `feat` bumps the minor and `fix` the patch: `bump-minor-pre-major` only, never `bump-patch-for-minor-pre-major`. `release-as: 0.1.0` is removed once 0.1.0 ships (ruled 2026-12-13) |
| R-17 | Image visibility | The GHCR package is made **public** at launch, right after the first image push and at the same time as the repo (irreversible) (ruled 2026-12-13) |
| R-18 | Deno supply chain | **Pin and verify everything.** The pins carry a full `deno.lock` (every package's integrity), and `deno cache` runs against it with a frozen lockfile, so no registry or mirror can swap a tarball. Every Deno child process gets `DENO_NO_UPDATE_CHECK=1` (P8) (ruled 2026-12-13) |
| R-19 | First npm publish | From the release workflow with a **one-time granular token**: scoped to the `@stainlex` org, "Bypass 2FA" on, 1-day expiry, stored only in a protected GitHub Environment with a required reviewer, used only by the npm job, never logged, revoked straight after. Trusted publishing (OIDC) takes over (ruled 2026-12-13) |
| R-20 | Trusted-publisher window | Confirm from npm's official docs whether a trusted publisher lapses when no OIDC publish succeeds within about 2 days. If it does, the launch runbook publishes a small 0.1.1 inside the window to activate it (ruled 2026-12-13) |
| R-21 | Lambda Deno from any OS | `stainlex monitor setup --platform linux-x64` fetches the Linux Deno the AWS Lambda layer needs, so Windows and macOS users can bundle scripted checks (ruled 2026-12-13) |

## The release path (R0–R8)

Each stage ends in a check that passes before the next stage starts. R1–R6 are build work on a release branch; R0
and R8 are the maintainer's actions.

### R0. Prerequisites (maintainer)

1. **The name** is final (R-7). Record it as a D-entry closing D10, and run the quick trademark search before
   launch.
2. **The repo goes public**, on the day of publishing. The package's `repository` and the README links point at
   it.
3. **The npm org** `stainlex` is created (done). Add a second owner or enable 2FA recovery so the org can't be lost.
4. **GHCR:** no setup is needed. The release workflow uses `GITHUB_TOKEN` with `packages: write`.

### R1. One bundled CLI package

Build `apps/cli` into a self-contained package, modelled on `apps/action/tools/bundle-action.mjs` and
`ship-assets.mjs`.

1. **The bundle:** esbuild with the `source` condition, `platform: node`, `format: esm`, `target: node24`, producing a
   single `dist/stainlex.mjs` with a `#!/usr/bin/env node` banner.
2. **Assets:** copied beside the bundle under `dist/assets/`, and found through **one asset-root resolver** instead
   of today's `../../` paths from each module. That covers:
   - the three target runtimes and their conformance files;
   - the conformance scenarios and fixtures;
   - the surface readers;
   - `packages/monitor/sandbox` and `packages/monitor/templates`;
   - `packages/monitor-runners/dist/runtime` (M16 proof, line 172);
   - the ruff and tree-sitter WASM files.

   The bundle and the repo checkout both use that resolver, so `pnpm test` keeps passing.
3. **Writable state** moves out of the package. Conformance writes `.fixtures/` inside `packages/conformance`, which
   fails in a read-only global `node_modules`. Build output goes to the OS temp or cache directory instead.
4. **One version source.** Today `--version`, generated headers, the monitor user agent and the `npx …@<version>`
   line read `packages/core/package.json`. The release version moves to one constant stamped into the bundle at build
   time, and the core path goes. Specs and fixtures that hard-code `0.0.0` read the constant.
5. **Runtime dependencies** the CLI spawns by resolving their bin are kept as **exact-pinned** dependencies:
   TypeScript and jest (for `check`), Prettier, Prism (the mock server), and the ruff and tree-sitter WASM packages.
   Everything else is bundled. **Prism is bundled too (R-8)**, so its install-time analytics dependency
   (`@scarf/scarf`) never reaches a user (P8). A spike task goes first: if Prism won't bundle cleanly, fall back to
   the `SCARF_ANALYTICS=false` guard plus a README note.
6. **Package metadata:**
   - `name: @stainlex/cli`, `version: 0.1.0`, `private` removed;
   - `bin: { stainlex }`, `engines.node >=24.18`;
   - `license: AGPL-3.0-or-later`, `repository`, `homepage`, `bugs`, `keywords`;
   - an explicit `files` allowlist (`dist/`, `LICENSE`, `LICENSE-EXCEPTION`, `README.md`);
   - `publishConfig.provenance: true`.

   Every other workspace package stays `private`.
7. **An npm README** (`apps/cli/README.md`) with absolute GitHub links. It covers install, the five commands that
   matter, the monitor quick start, the licence and the generated-output exception.

**Check:**
- `npm pack` produces one tarball under a stated size budget, with no `src/`, specs, `.cache`, fixtures beyond the
  runtime set, or secrets.
- `npm publish --dry-run` passes.

### R2. `stainlex monitor setup`

A command that prepares scripted checks on a fresh machine.
- It reads the Deno version and the libraries' URLs and sha256 values from the same pinned data as
  `tools/seeds/deno.json`, bundled into the CLI.
- It downloads Deno for the current platform (win32-x64, linux-x64, darwin-arm64 and darwin-x64; others are refused
  with a clear diagnostic) and the script libraries (chai, moment, underscore, crypto-js).
- It verifies every hash and writes to the user's cache directory (`STAINLEX_DENO_DIR`, or an OS-standard default).
- `monitor run` and `daemon` find it there with no environment variables, and `STAINLEX_TOOLCHAIN_DENO` and
  `STAINLEX_DENO_DIR` still override.
- Network use happens only inside this command, prints what it fetches, and sends nothing (P8). The "run `pnpm
  seed:deno` in a stainlex checkout" hints become "run `stainlex monitor setup`".

**Check:** on a clean machine with no repo, `setup` followed by a scripted check passes. A tampered download fails
the hash check with a clear `Monitor/*` diagnostic.

### R3. Install tests from the tarball

A new e2e spec, `release-tarball.e2e.spec.ts`:
1. Pack the CLI and install the tarball into an empty temp project with npm (not pnpm), with no workspace on the
   path.
2. Run `stainlex --version` and `stainlex build` on the TypeScript fixture.
3. Run `monitor import runscope` on a neutral fixture, `monitor generate`, and `monitor run` against the e2e scripted
   server.
4. Run `monitor init --target github`, then `monitor bundle --target aws-lambda`.
5. Run `monitor setup` against a local file server that serves the pinned archives. Tests never hit the internet.

This spec runs on Windows locally and on Linux in CI. macOS is checked by hand at R8.

**Check:** the spec is green on both, and the installed CLI's output is byte-identical to the repo build's for the
determinism fixtures (P3).

### R4. The monitor image

Rebuild `docker/monitor/Dockerfile` around the released package instead of the whole checkout.
1. **Stages:**
   - **deno:** the pinned Deno, sha256-checked, as today;
   - **seed:** `stainlex monitor setup` into `/opt/deno-dir`;
   - **runtime:** `node:24.22.2-bookworm-slim` with `npm install -g` of the packed tarball (the exact one being
     released), Deno and the seeded cache. No source, no dev dependencies.
2. **Runtime settings:**
   - non-root `node` user;
   - `VOLUME /state`, `WORKDIR /work`;
   - `ENTRYPOINT ["stainlex", "monitor", "daemon", "--state", "/state/state.json"]`;
   - a `HEALTHCHECK` on state-file freshness (R-13);
   - OCI labels: source, version, licence, revision.
3. **Platform:** amd64 only, because the Deno seed has no linux-arm64 build. arm64 follows once it does.
4. **Templates follow:**
   - `gcp-Dockerfile.cloud-run` uses `FROM ghcr.io/balaji-buildx/stainlex-monitor:<version>` and the `stainlex`
     entrypoint;
   - `compose.example.yml` pulls the image instead of building it;
   - `tools/monitor-docker.spec.ts` is updated.
5. **Tags:** `0.1.0`, `0.1` and `latest`.

**Check:**
- the image builds from the tarball;
- a scripted check passes inside it, offline;
- it runs as non-root;
- it is smaller than today's image (target under 600 MB, mostly Deno);
- `docker scout` or `trivy` shows no critical CVEs in the base image.

### R5. Release workflow and changelog

A new `.github/workflows/release.yml`, run by hand with a `version` input, on the `release-action.yml` pattern:
actions pinned by SHA, least-privilege jobs, `persist-credentials: false`.
1. **gate:** the full CI (`ci.yml`, called as a reusable workflow) plus the R3 tarball spec.
2. **build:** packs the tarball once. It is uploaded as an artefact, and every later job uses that same file.
3. **npm:** `npm publish <tarball> --provenance --access public`. The first publish (0.1.0) is done by hand by the
   maintainer, because a package must exist before a trusted publisher can be set (F39). After that, publishing
   uses npm **trusted publishing (OIDC)**, with no token stored.
4. **image:** `docker buildx` push to GHCR with `--provenance` and `--sbom`, then a keyless **cosign** signature.
5. **github-release:** a tag `v<version>`, a GitHub Release with the changelog section, the tarball and `SHA256SUMS`.

**Changelog (R-9):** a root `CHANGELOG.md` kept by release-please from Conventional Commits. The repo already uses
release-please files for generated SDKs (S5); here it runs on stainlex itself. A standing release PR holds the next
version, and merging it creates the tag that the release workflow publishes.

**Check:** a dry run of the workflow on the public repo, on the release tag with `dry-run: true`, publishes nothing and
passes every job (controller ruling 2026-12-13: a private fork cannot produce provenance).

### R6. Docs, website and names

1. **Repo docs:**
   - README: replace "not published to npm yet" with `npm i -g @stainlex/cli` or `npx @stainlex/cli`, plus a Docker
     section, and fix the "phase 2 complete" badges;
   - `docs/agents/monitor*.md`, the migration guide, and the GitHub and GitLab templates: drop "until the release
     bundles them (task 992)" and point at `stainlex monitor setup`.
2. **Website:**
   - the "not on npm yet" lines (`stainless-alternative.vue`, the generate pages) and the blog's `git clone` steps;
   - the quick-start commands in `config/site.ts`: `npx @stainlex/cli …` is right for `latest`, and the generated
     workflow pins `@stainlex/cli@<version>`, as `monitor init` writes today;
   - the "Runscope import" comparison cell and the blog M1 launch gate are lifted once 0.1.0 includes the importer;
   - the measured import figure is re-measured on the released CLI before it's shown.
3. **Names to confirm** (`m13` and `m16` names pages): settle the open public names before 0.1.0, since they become
   API.
4. **CLI fix (R-14):** the failing-assertion line reads `expected matchesSchema, got at /total: expected number, got
   "84.00"`. Make it read `at /total: expected number, got "84.00"`, then refresh the website's run log from a real
   run.
5. **Website logos (R-14):** the six open-source tools' repo-hosted logos (Hurl, Gatus, Step CI, openstatus, OpenAPI
   Generator, Hey API), each used only after its repo licence is checked to cover the logo and recorded in
   `THIRD_PARTY_NOTICES.md`. Cloudflare's company logo stays on Cloudflare Forge.

### R7. Supply-chain trust

These replace obfuscation:
- npm provenance on every version;
- a GHCR image with SBOM, provenance and a cosign signature;
- `SHA256SUMS` on the GitHub Release;
- a `SECURITY.md` with a private disclosure address;
- a release checklist that runs the hosted-name guard and a secret scan on the packed tarball.

### R8. Launch (maintainer, with me alongside)

1. Merge the release branch.
2. Make the repo public.
3. Run the release workflow for `0.1.0`. Its npm job stops at the manual first-publish step:
   `npm publish <tarball> --provenance --access public` from the maintainer's logged-in npm.
4. Set up the npm trusted publisher for `release.yml`.
5. Re-run the workflow's image and release jobs.
6. **Verify:**
   - `npx @stainlex/cli --version` on Windows, macOS and Linux;
   - `docker run ghcr.io/balaji-buildx/stainlex-monitor:0.1.0`;
   - `npm view @stainlex/cli` shows provenance;
   - `cosign verify` on the image.
7. Deploy the website with the release copy, apply any pending D1 migration, and lift the blog M1 gate.

## Roadmap after 0.1

| Version | Contents |
|---|---|
| 0.1.x | Fixes from launch feedback: the unconfirmed subtest uuid match (needs a real bucket export), install issues per OS |
| 0.2 | Phase 3 M8–M10: the MCP server (F31) and the generated Go CLI (F30) for customers' SDKs; arm64 images once the Deno seed has linux-arm64 |
| 0.3 | M11–M12: `stainlex mcp` (F47) and the phase 3 parity proof |
| 1.0 | The criteria to be written as a D-entry before 0.3 ends: a stable `stainless.yml` and check-file contract, a documented deprecation policy, and Windows, macOS and Linux CI |

stainlex Cloud (hosted builds and monitoring) is separate from this numbering. It needs the P8 SaaS amendment first.

## Risks

- **Bundling breaks a path-dependent asset.** Mitigation: the one asset-root resolver, plus the R3 tarball spec
  running every command family from an installed tarball.
- **Prism's analytics dependency reaches users.** Mitigation: the R1 spike, then the env guard and a README note.
- **Determinism drift between the repo build and the installed CLI.** Mitigation: the byte-identity check in R3.
- **The first npm publish is manual.** Mitigation: a written R8 runbook, and the tarball built by CI so the
  maintainer publishes the exact audited file.
- **CI cost.** The release gate runs the full CI once per release, by hand, as today.

## Size

About 25 tasks across R1–R7, in three lanes after R1 lands:
- R2 and R3;
- R4;
- R5 and R6.

R1 is on the critical path. A task plan with briefs follows once this page is approved.

The task plan: [tasks 1](release-0.1-tasks-v1.md), [tasks 2](release-0.1-tasks-2-v1.md), [tasks 3](release-0.1-tasks-3-v1.md) and
[tasks 4](release-0.1-tasks-4-v1.md).
