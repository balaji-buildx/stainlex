---
title: stainlex conformance
description: "Run the conformance scenarios against a target."
order: 12
---

# stainlex conformance

<!-- generated:start -->
**Usage**

```sh
stainlex conformance [flags]
```

**Flags**

- `--target <target>`

  the target whose conformance driver runs

  Required

- `--scenario <pattern>`

  run only the scenarios matching <row>/<id> or <id>; * matches any run of characters except /; repeatable (default: every scenario, with the row audit)

- `--runtime <executable>`

  path to the JS runtime executable file that runs the drivers, not a command name (default: stainlex's own Node)

- `--isolated`

  build the fixtures in a fresh directory removed after the run, so runs in one checkout never share them

- `--build-variant <name>`

  run only the driver's build variant <name>, such as v2 for go (default: every build variant)

**Global flags**

Every command also takes the [global flags](../global-flags.md): `--version`, `--spec`, `--allow-remote-refs`, `--config`, `--format`, `--fail-on`, `--verbose`, `--debug`, `--help`.
<!-- generated:end -->

## Rules

TODO: write this section.

## Examples

TODO: write this section.

## Exit codes

TODO: write this section.

## See also

TODO: write this section.
