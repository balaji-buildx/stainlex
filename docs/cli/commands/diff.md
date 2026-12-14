---
title: stainlex diff
description: "Diff the SDK public surface between two revisions of the spec and config."
order: 3
group: Build and release
---

# stainlex diff

<!-- generated:start -->
**Usage**

```sh
stainlex diff <base> [head] [flags]
```

**Arguments**

- `base`: the revision built as the baseline
- `head`: the revision built as the new side (default: the working tree)

**Flags**

- `--breaking`

  raise Breaking/* diagnostics and run the baseline compile check

- `--sdk-repo <dir>`

  the SDK repository whose baseline tests the compile check uses (default: the base build's own tests)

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
