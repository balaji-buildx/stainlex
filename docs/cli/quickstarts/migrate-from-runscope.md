---
title: Migrate Runscope tests with the CLI
description: "Migrate Runscope tests (now BlazeMeter API Monitoring) to stainlex monitor: export a bucket, convert it with the CLI and run the checks."
order: 4
group: Quickstarts
---

# Migrate Runscope tests to stainlex monitor

Runscope is sold today as BlazeMeter API Monitoring, by Perforce. This page shows how to migrate Runscope tests to stainlex checks. You need
Node 24 or later. Run each command with `npx @stainlex/cli`.

## 1. Look at what the import would write

Export each test from Runscope as JSON, with its environment files, into `export/`. Then do a dry run:

```sh
$ npx @stainlex/cli monitor import runscope export/tests.json export/environments/shared.json export/environments/production.json --dry-run
Would write monitors/cart-lifecycle.monitor.yml
Would write monitors/payment-flow.monitor.yml
Would write monitors/order-history.monitor.yml
Would write monitors/catalogue.monitor.yml
Would write monitors/environments.yml
Would write monitors/runscope-import-report.md
# Runscope import report
…
```

It listed the files and wrote none. Read the report table: it shows, for each test, how many steps came across
unchanged.

You can skip the export. Set `RUNSCOPE_ACCESS_TOKEN` to your Runscope token and pass `--bucket <key>` instead of the
files. Without the token it stops:

```sh
$ npx @stainlex/cli monitor import runscope --bucket checkout
error: No Runscope token was found: set the RUNSCOPE_ACCESS_TOKEN environment variable.
```

## 2. Migrate the Runscope tests

```sh
$ npx @stainlex/cli monitor import runscope export/tests.json export/environments/shared.json export/environments/production.json
Wrote monitors/cart-lifecycle.monitor.yml
Wrote monitors/payment-flow.monitor.yml
Wrote monitors/order-history.monitor.yml
Wrote monitors/catalogue.monitor.yml
Wrote monitors/environments.yml
Wrote monitors/runscope-import-report.md
```

It wrote one check per test, the environments, and the report. It moved secrets to `{{env.NAME}}` references, so export
each variable the report names. It never overwrites a file.

## 3. Run the checks

```sh
$ npx @stainlex/cli monitor run
PASS health (21 ms)
FAIL orders (22 ms)
  orders failed at step 1 of 1: GET http://127.0.0.1:4599/orders (attempt 1 of 1)
  • status equals 200: expected equals 200, got 500
  • Response: 500 in 16 ms
    {"error":"database unavailable"}
1 of 2 checks passed, 1 failed, 0 skipped; Slack: 0 sent, 0 failed
```

This output is from two sample checks. The command exits 1 when a check fails. To get Slack alerts, export your webhook
URL where the checks' `slack.webhook` reads it.

## 4. Run them in CI

```sh
$ npx @stainlex/cli monitor init --target github
Wrote .github/workflows/stainlex-monitor.yml
```

This wrote a GitHub Actions workflow with a cron schedule. Add your secrets to the repository, then commit the workflow.

## Next steps

- [`monitor import runscope`](../commands/monitor-import-runscope.md): every option and exit code.
- [`monitor run`](../commands/monitor-run.md) and [`monitor init`](../commands/monitor-init.md).
- [Migrate from Runscope in 10 minutes](../../../wiki/04-migration/runscope-migration-guide.md): the full guide.
- [What each Runscope field becomes](../../../wiki/04-migration/runscope-mapping.md)
