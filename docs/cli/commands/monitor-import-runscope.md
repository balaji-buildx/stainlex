---
title: stainlex monitor import runscope
description: "Convert Runscope export files, or a bucket pulled through its API."
order: 4
group: Monitor
---

# stainlex monitor import runscope

<!-- generated:start -->
**Usage**

```sh
stainlex monitor import runscope [files...] [flags]
```

**Arguments**

- `files`: Runscope export files to read

**Flags**

- `--bucket <key>`

  the key of the Runscope bucket to pull through the API, using the token from --token-env

- `--token-env <NAME>`

  the variable that holds the Runscope token (default: `RUNSCOPE_ACCESS_TOKEN`)

- `--api-url <url>`

  the Runscope API's base URL (default: `https://api.runscope.com`)

- `--out <dir>`

  the directory the check files and the report go under (default: `monitors`)

- `--dry-run`

  list the files that would be written and write none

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
