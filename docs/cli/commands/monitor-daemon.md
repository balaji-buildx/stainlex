---
title: stainlex monitor daemon
description: "Run every check when it is due, until interrupted."
order: 7
group: Monitor
---

# stainlex monitor daemon

<!-- generated:start -->
**Usage**

```sh
stainlex monitor daemon [flags]
```

**Flags**

- `--dir <dir>`

  the directory of the check files (default: `monitors`)

- `--state <file>`

  the file that keeps each check's last status and run time between runs (default: `.stainlex/monitor-state.json`)

- `--environment <name>`

  the environment to run in (default: each check's own)

- `--label <text>`

  the label the report and the Slack header carry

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
