---
title: stainlex monitor serve
description: "Serve POST /run, which runs the due checks once (Cloud Run)."
order: 8
group: Monitor
---

# stainlex monitor serve

<!-- generated:start -->
**Usage**

```sh
stainlex monitor serve [flags]
```

**Flags**

- `--dir <dir>`

  the directory of the check files (default: `monitors`)

- `--state <file|gs://bucket/object>`

  the file, or the Cloud Storage object, that keeps each check's last status and run time between runs (default: `.stainlex/monitor-state.json`)

- `--report-prefix <dir|gs://bucket/prefix>`

  where the HTML run reports are kept (default: none)

- `--port <n>`

  the port to listen on (default: PORT, else 8080)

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
