---
title: Global flags
description: "The flags every stainlex command takes, before or after the command."
order: 2
---

# Global flags

<!-- generated:start -->
**Flags**

- `-V, --version`

  output the version number

  Built in to commander.

- `--spec <path>`

  an OpenAPI spec to read instead of the workspace file's or the openapi.yml or openapi.json in the working directory; repeat it for several specs

- `--allow-remote-refs`

  fetch remote $ref documents over HTTPS

- `--config <path>`

  the config file to read instead of the workspace file's or the stainlex.yml or stainless.yml in the working directory

- `--format <format>`

  how results are printed: jsonl is for lint --watch, preview --watch and monitor daemon only, and junit for monitor run only (default: `pretty`)

  Choices: pretty, json, jsonl, junit

- `--fail-on <severity>`

  the lowest diagnostic severity that fails the run with exit 1, or never to not fail on diagnostics (default: `error`)

  Choices: never, note, warning, error, fatal

- `--verbose`

  report each discovery step and the resolved editions as notes

- `--debug`

  print the stack trace of an internal error

- `-h, --help`

  display help for command

  Built in to commander.
<!-- generated:end -->

TODO: write how the global flags combine with command flags.
