---
title: API monitoring CLI quickstart
description: "API monitoring CLI quickstart: write checks, run them from the command line with the stainlex CLI, post failures to Slack and schedule the run."
order: 3
group: Quickstarts
---

# API monitoring CLI quickstart

This API monitoring CLI quickstart takes about five minutes. You write checks for your API, run them, and schedule them in CI. You need Node 24 or later. Run each command with
`npx @stainlex/cli`, or install it with `npm i -g @stainlex/cli` and run `stainlex`.

## 1. Set up the script runtime

```sh
$ npx @stainlex/cli monitor setup
Deno: <path>
Script libraries: <dir>
```

This downloads the pinned Deno and caches the script libraries. Checks with scripts need it. Skip it if yours have none.

## 2. Write the checks

If you have an OpenAPI spec and a `stainless.yml`, generate starter checks from them:

```sh
$ npx @stainlex/cli monitor generate
warning Monitor/GenerateMethodSkipped
  cards.retrieve was left out: card_id has no example, and no list whose items have an id gives one to take it from.
warning Monitor/GenerateMethodSkipped
  accounts.cards.list was left out: it needs a path parameter.
Wrote monitors/generated/cards.monitor.yml
```

It wrote one check file and left out two methods it cannot call. It never overwrites a file.

Or write a check by hand in `monitors/health.monitor.yml`:

```yaml
name: health
steps:
  - request:
      method: GET
      url: "{{env.API_BASE_URL}}/health"
    assert:
      - source: status
        is: equals
        value: 200
```

## 3. Run the API monitoring checks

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

This output is from two sample checks. `health` passed and `orders` failed, so the command exited 1. It also wrote the
HTML report `.stainlex/monitor-report.html`. Open it in a browser to see every step.

## 4. Run them on a schedule

```sh
$ npx @stainlex/cli monitor init --target github
Wrote .github/workflows/stainlex-monitor.yml
```

This wrote a GitHub Actions workflow that runs the checks on a cron schedule. Commit it. Use `--target gitlab` for
GitLab CI.

To get alerts in Slack, add a webhook route to a check and store the URL as a CI secret:

```yaml
slack:
  webhook: "{{env.SLACK_WEBHOOK_URL}}"
```

Stainlex posts one message per run, with a card per check. Failed checks come first.

## Next steps

- [`monitor run`](../commands/monitor-run.md): every option, the exit codes and the JSON report.
- [`monitor generate`](../commands/monitor-generate.md) and [`monitor init`](../commands/monitor-init.md).
- [`monitor explain`](../commands/monitor-explain.md): what failed, and the command to run next.
- [`monitor init`](../commands/monitor-init.md) also writes AWS Lambda, Cloudflare Workers and Cloud Run files.
- [Write steps and assertions](../../agents/monitor.md)
