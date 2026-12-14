---
title: stainlex migrate
description: "Report how every key of an existing stainless.yml and every spec extension is handled."
order: 1
group: Migrate
---

# stainlex migrate

<!-- generated:start -->
**Usage**

```sh
stainlex migrate [flags]
```

**Flags**

- `--out <dir>`

  also write migration-report.md and migration-report.json to <dir>

- `--write`

  also rewrite the config: rename targets.node to targets.typescript

- `--check-export`

  also check the Stainless export: the config, the spec, the mirrors, open conflict PRs and the release snapshot

- `--repo <path>`

  a mirrored SDK repository (git clone --mirror) to check with --check-export; repeatable

- `--config-repo <path>`

  the repository the config was cloned from, to check its history with --check-export

- `--transformed-spec <path>`

  the exported transformed spec, checked by --check-export (location UNCONFIRMED)

- `--build-record <path>`

  the exported build record, checked by --check-export (location UNCONFIRMED)

**Global flags**

Every command also takes the [global flags](../global-flags.md): `--spec`, `--allow-remote-refs`, `--config`, `--format`, `--fail-on`, `--verbose`, `--debug`, `--help`.
<!-- generated:end -->

## Rules

TODO: write this section.

## Examples

TODO: write this section.

## Exit codes

TODO: write this section.

## See also

TODO: write this section.
