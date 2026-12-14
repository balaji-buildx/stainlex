---
title: stainlex build
description: "Build every enabled target and run its checks."
order: 1
group: Build and release
---

# stainlex build

<!-- generated:start -->
**Usage**

```sh
stainlex build [flags]
```

**Flags**

- `--target <target>`

  build only this enabled target, and with --integrate integrate only it; repeatable (default: every enabled target)

- `--skip-tests`

  skip the SDK's tests after generation (the type-check still runs)

- `--integrate`

  build in a scratch directory and commit onto the 'generated' branch of the clone at each target's output_path (which must be a clone of its production_repo)

- `--push`

  with --integrate, push 'generated' to origin after each commit, fast-forward only

- `--resume`

  with --integrate, resume after the conflict review merges, and fail while it is still open (the next build resumes too)

- `--config-branch <name>`

  with --integrate, build config branch <name>: commit onto 'codegen/<name>' and integrate onto 'integrated/<name>', leaving 'generated' and the integrated branch alone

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
