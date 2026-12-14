---
title: Stainless SDK migration guide with the CLI
description: "Stainless SDK migration guide: lint your stainless.yml, adopt the SDK repo and check for breaking changes with the stainlex CLI, step by step."
order: 5
group: Quickstarts
---

# Stainless SDK migration guide: move to stainlex with the CLI

This Stainless SDK migration guide has four steps. Stainlex reads an unchanged `stainless.yml`. You check it, build the SDK, then adopt the repository you already
publish from. You need Node 24 or later. Run each command with `npx @stainlex/cli`. The output below is from a small
sample project.

No `stainless.yml` yet? `stainlex init --org <name>` writes a first config from your spec.

## 1. Start the Stainless SDK migration

```sh
$ npx @stainlex/cli migrate
# stainlex migrate report
## Inputs
- Config: `stainless.yml` (found by: the workspace file's stainless_config)
- Specs: `openapi.yml`
…
## Next steps
1. Settle 1 undocumented key(s) or extension(s): …
2. Run `stainlex build` to generate the SDKs.
…
Result: PASSED (0 errors, 0 warnings)
```

The report says how each key is handled. It changed nothing. Add `--write` to rename `targets.node` to
`targets.typescript`.

## 2. Lint

```sh
$ npx @stainlex/cli lint
note Endpoint/NotConfigured openapi.yml:46:5 /paths/~1internal~1health/get
  get /internal/health is not bound to any method in the config, so no code is generated for it.
1 diagnostic(s); the run succeeded.
```

One note, no errors. The command exits 1 only for a diagnostic at or above `--fail-on`, which is `error` by default.

## 3. Build

```sh
$ npx @stainlex/cli build --skip-tests
note Build/TestsSkipped [typescript]
  The SDK's tests were not run for the typescript target because of --skip-tests.
…
Wrote typescript to out/typescript (68 files); lint and tests passed.
2 diagnostic(s); the run succeeded.
```

It wrote the TypeScript SDK to `out/typescript`. Drop `--skip-tests` to run the SDK's own tests too.

## 4. Adopt the existing repository

```sh
$ npx @stainlex/cli adopt sdk
error: adopt needs --frozen-at <time>, an ISO 8601 time such as 2026-11-13T09:00:00Z.
```

A fresh adoption needs the time you froze Stainless. Run it again with `--frozen-at <time>`. Stainlex then rebuilds the
`generated` baseline in a scratch clone and checks the drift. It never writes to your repository. Add `--push` and
`--bot-identity` only when you are ready to publish.

## Next steps

- [Migration runbook](../../../wiki/04-migration/runbook.md): the whole move, step by step, with a check for each.
- [Repo adoption](../../../wiki/04-migration/repo-adoption.md): what adopt checks and why.
- [`diff`](../commands/diff.md): check the SDK's public surface for breaking changes between two revisions.
- [`migrate`](../commands/migrate.md), [`lint`](../commands/lint.md), [`build`](../commands/build.md) and [`adopt`](../commands/adopt.md).
