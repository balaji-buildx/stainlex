---
title: stainlex monitor run
description: "Run the checks once, post to Slack and write the state file."
order: 6
group: Monitor
---

# stainlex monitor run

<!-- generated:start -->
**Usage**

```sh
stainlex monitor run [names...] [flags]
```

**Arguments**

- `names`: the checks to run (default: every check)

**Flags**

- `--dir <dir>`

  the directory of the check files (default: `monitors`)

- `--state <file>`

  the file that keeps each check's last status and run time between runs (default: `.stainlex/monitor-state.json`)

- `--due`

  run only the checks whose schedule is due

- `--environment <name>`

  the environment to run in (default: each check's own)

- `--label <text>`

  the label the report and the Slack header carry

- `--runner-interval <duration>`

  the CI runner's interval, a whole number and one of s, m, h or d, such as 15m

- `--no-notify`

  do not post to Slack

- `--report-file <file>`

  the self-contained HTML run report (default: `.stainlex/monitor-report.html`)

- `--no-report-file`

  do not write the HTML run report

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
