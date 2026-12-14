---
title: stainlex monitor init
description: "Write the deploy files that run the checks on a schedule, never over a file."
order: 9
group: Monitor
---

# stainlex monitor init

<!-- generated:start -->
**Usage**

```sh
stainlex monitor init [flags]
```

**Flags**

- `--target <target>`

  what to write the deploy files for

  Choices: github, gitlab, aws-lambda, cloudflare-workers, gcp-cloud-run

- `--dir <dir>`

  the directory of the check files (default: `monitors`)

- `--output <path>`

  the workflow file for a CI target, or the directory the files go under for a serverless one (default: the target's own paths)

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
