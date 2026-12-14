---
title: stainlex monitor
description: "Run API checks against your SDK and its API."
order: 1
group: Monitor
---

# stainlex monitor

<!-- generated:start -->
**Usage**

```sh
stainlex monitor <command>
```

**Subcommands**

- [`stainlex monitor run`](monitor-run.md): Run the checks once, post to Slack and write the state file.
- [`stainlex monitor daemon`](monitor-daemon.md): Run every check when it is due, until interrupted.
- [`stainlex monitor serve`](monitor-serve.md): Serve POST /run, which runs the due checks once (Cloud Run).
- [`stainlex monitor init`](monitor-init.md): Write the deploy files that run the checks on a schedule, never over a file.
- [`stainlex monitor import`](monitor-import.md): Convert Runscope tests to check files, never over a file.
- [`stainlex monitor generate`](monitor-generate.md): Write starter checks from the SDK model, never over a file.
- [`stainlex monitor bundle`](monitor-bundle.md): Write a deployable bundle of the checks for a serverless runner, never over a file.
- [`stainlex monitor setup`](monitor-setup.md): Download the pinned Deno and cache the script libraries, so monitor run works offline.
- [`stainlex monitor explain`](monitor-explain.md): Explain each failed check of a run report and say what to run next.
- [`stainlex monitor schema`](monitor-schema.md): Print the bundled check-file JSON schema.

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
