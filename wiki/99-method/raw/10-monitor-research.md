---
title: Raw 10 — API monitoring research (Runscope, the market, stainlex fit)
round: monitor
date: 2026-12-10
---

# Raw 10 — API monitoring research (2026-12-10)

Research for **F48, stainlex monitor**: a CLI-only, AI-managed replacement for Runscope-style API monitoring. Three
read-only surveys ran on 2026-12-10: Runscope as it is today, the monitoring market, and how the feature fits
stainlex. Every URL below was retrieved on **2026-12-10**. Anything not checked against a primary source is marked
**UNCONFIRMED**. Vendor documentation is paraphrased, never copied. This page is immutable once committed; corrections
go in a new raw file.

---

## 1. Runscope today

### 1.1 Status and ownership

- **History:**
  - CA Technologies acquired Runscope in September 2017
    ([SiliconANGLE](https://siliconangle.com/2017/09/28/ca-acquires-runscope-round-api-testing-monitoring-portfolio/)).
  - Broadcom bought CA in 2018.
  - Runscope and BlazeMeter were combined in July 2019.
  - Perforce completed its purchase of BlazeMeter on 2021-11-01 ([Wikipedia](https://en.wikipedia.org/wiki/Runscope)).
- **It is still running, as "API Monitoring" inside BlazeMeter.** Runscope logins redirect to BlazeMeter, and the help
  page says the features "remain intact". It was last published 2026-12-07 and gives no end-of-life date
  ([BlazeMeter for Runscope users](https://help.blazemeter.com/docs/guide/getting-started-blazemeter-for-runscope-users.html)).
  - `runscope.com/docs/*` redirects (301) to help.blazemeter.com.
  - The status page still lists "API Monitoring (Runscope)" maintenance
    ([status](https://status.blazemeter.com/incidents/bztnyb332hzr)).
- **It is still developed.** New step types include MCP, WebSocket, cURL, incoming request and conditional loop
  ([test steps](https://help.blazemeter.com/docs/guide/api-monitoring-test-steps.html)).
- **Partial deprecations only:**
  - Its integration with the Layer7 API Developer Portal, deprecated 2021-09-22
    ([Broadcom](https://support.broadcom.com/web/ecx/support-content-notification/-/external/content/ProductAdvisories/Deprecation-Notice-for-Runscope-Integration-in-Layer7-API-Developer-Portal/18992)).
  - Traffic Inspector, shut down per a competitor's guide
    ([Moesif](https://www.moesif.com/blog/companies/runscope/Migration-guide-for-Runscope-Traffic-Inspector/)). The date
    is UNCONFIRMED.
- **The "EOL" tag.** PeerSpot labels the product "Runscope [EOL]"
  ([PeerSpot](https://www.peerspot.com/products/runscope-pros-and-cons)). The vendor contradicts it.
- **No user migration threads found** on Reddit or Hacker News. The only "alternative" pages are vendor pages:
  [Checkly](https://checklyhq.com/alternative-runscope),
  [Better Stack](https://betterstack.com/community/comparisons/runscope-alternative/),
  [Assertible](https://assertible.com/runscope-alternative).

**Reading:** position stainlex monitor as a way out of an expensive, merged product, not as a replacement for a dead
one.

### 1.2 Product model

- **Buckets** contain tests; tests contain steps.
- **Step types** ([test steps](https://help.blazemeter.com/docs/guide/api-monitoring-test-steps.html)):
  - request;
  - pause: 1–180 s in the guide, 1–120 s in the API reference (a conflict);
  - condition;
  - conditional loop: at most 100 iterations or 11 minutes;
  - subtest;
  - Ghost Inspector: needs a connected account;
  - newer: MCP, WebSocket, cURL, incoming request (waits up to 10 minutes).

  The export's `step_type` includes `request`. The Terraform provider also lists `pause`, `condition`, `subtest` and
  `ghost` ([Terraform](https://www.terraform.io/docs/providers/runscope/r/step.html)).
- **Environments** are test-specific or shared (bucket-level), linked through `parent_environment_id`. Fields
  ([test detail API](https://help.blazemeter.com/apidocs/api-monitoring/tests_test_detail.htm)):
  - variables and scripts: `initial_variables`, `script`, `script_library`, `pre_request_scripts`,
    `post_response_scripts`;
  - run behaviour: `retry_on_failure`, `stop_on_failure`, `verify_ssl`, `preserve_cookies`;
  - request settings: `client_certificate`, `headers`, `auth`;
  - where it runs: `regions`, `remote_agents`;
  - notifications: `emails{notify_on, notify_threshold, notify_all}`, `webhooks`, `integrations`.
- **Assertions** ([assertions](https://help.blazemeter.com/docs/guide/api-monitoring-validating-responses-with-assertions.html)):
  - Sources: header, JSON body, XML body, text body, status code, response time, response size.
  - Comparisons: empty, not empty, equals, not equals, contains, not contains, has key, has value, is null, is a
    number, less than, less than or equal, greater than, greater than or equal, equals (number).
  - Export enum names seen: `equal`, `equal_number`, `is_less_than_or_equal`. Sources seen: `response_status`,
    `response_json`, `response_time`. The other enum names are UNCONFIRMED.
- **Variable extraction** has the same shape, e.g. `{source: response_json, property: deck_id, name: currentDeckId}`.
  Values are referenced as `{{var}}`.
- **Scripts** run in a sandboxed JavaScript engine, "V8-compatible 3.28"
  ([engine](https://help.blazemeter.com/docs/guide/api-monitoring-script-engine-overview.html)).
  - Built-in libraries ([libraries](https://help.blazemeter.com/docs/guide/api-monitoring-included-libraries.html)):
    Underscore 1.13.6, Chai 4.3.8, Chai JSON-Schema 1.1.0, chai-fuzzy, Moment 2.29.4, CryptoJS 3.1.2, json2.js,
    marknote 0.5.1.
  - Custom libraries can be uploaded.
- **Authentication helpers:** Basic, OAuth 1.0, OAuth 2.0 and client certificates, per request or per environment
  ([auth](https://help.blazemeter.com/docs/guide/api-monitoring-environment-headers-and-authentication.html)).
- **Schedules** ([scheduling](https://help.blazemeter.com/docs/guide/api-monitoring-scheduling-test-runs.html)):
  - Daily intervals range from 30 seconds (paid plans) to 1 day. Weekly, monthly and cron (UTC) schedules are also
    available.
  - Each schedule needs an environment; the recommended maximum is 10 schedules per test.
  - Pausing is per shared environment.
  - The exact list of preset intervals is UNCONFIRMED.
- **Locations:** 19 cloud regions (us1–us6, eu1–eu3, au1, sg1, hk1, jp1, br1, in1, ca1, gc1, gcpeu3, gcpus8) plus
  on-premises Radar Agents ([locations](https://help.blazemeter.com/docs/guide/api-monitoring-global-locations.html)).
- **Retries:** "Retry on Failure"
  ([behaviors](https://www.runscope.com/docs/api-testing/behaviors/intro.html)). Per-request timeout, history retention
  and shareable result URLs are UNCONFIRMED.
- **Run records:** status, assertion, extractor and script counts, region, `remote_agent`, `schedule_uuid`.

### 1.3 Notifications and integrations

- **Channels** ([overview](https://help.blazemeter.com/docs/guide/api-monitoring-notifications-overview.html)):
  - Built in: email, webhooks, advanced webhooks.
  - Third-party: Slack, PagerDuty, VictorOps, Microsoft Teams (Preview), Grove, Zapier, OpsGenie, ServiceNow.
- **Email triggers:** all runs, all failures, N consecutive failures at one location, API failure, Radar Agent failure,
  and optionally back to passing.
- **Webhooks** fire on every run.
- **A bucket-level pause mutes all channels.** Alerts missed while paused are not sent later.
- **Slack** works through the "Runscope (Legacy)" Slack app webhook, per test or per bucket
  ([Slack](https://help.blazemeter.com/docs/guide/api-monitoring-slack-integration.html)). The message content and when
  it is sent are **UNCONFIRMED**.
- **VictorOps** supports a threshold of N consecutive failures
  ([VictorOps](https://help.blazemeter.com/docs/guide/api-monitoring-victorops-integration.html)).
- **Historical integrations:**
  - Datadog: an event per run ([Runscope Datadog](https://www.runscope.com/docs/api-testing/datadog)).
  - Splunk On-Call
    ([Splunk](https://help.splunk.com/en/splunk-observability-cloud/splunk-on-call/integrations-with-splunk-on-call/runscope-integration-for-splunk-on-call)).
  - HipChat, New Relic and Jira: UNCONFIRMED.

### 1.4 API and portability

- **API surface:** buckets, tests, steps, environments, schedules, results and account
  ([API index](https://help.blazemeter.com/apidocs/api-monitoring/index.htm)).
  - The base `https://api.runscope.com` is inferred.
  - Known paths: `/account`, `/buckets`, `/buckets/{key}`, `/buckets/{key}/environments`, `.../tests/{id}/steps`
    ([Jentic](https://jentic.com/apis/runscope.com/runscope.md),
    [steps](https://help.blazemeter.com/apidocs/api-monitoring/steps_adding_steps.htm)).
- **Auth** is OAuth2 authorization-code, and creating an app also yields a personal token. The header form
  `Authorization: Bearer` is **UNCONFIRMED** ([auth](https://help.blazemeter.com/apidocs/api-monitoring/authentication.htm)).
- **Export JSON** ([example gist](https://gist.github.com/mansilladev/53182bc37f04d3482d5b)):
  - Test level: `name`, `version`, `exported_at`, `description`, `trigger_url`, `steps[]`.
  - Each step: `step_type`, `method`, `url`, `note`, `body`, `form`, `args`, `auth`, `headers`, `fragment`,
    `variables[]{source, property, name}`, `assertions[]{source, comparison, property, value}`, `scripts[]{value}`.
  - The API detail adds `before_scripts`, `skipped` and `multipart_form`.
  - **The gist's export has no environments.** The full shape of an environment export is UNCONFIRMED.
- **Import formats:** native (1–99 steps), Swagger 2, OpenAPI 3, Postman v1/v2.1, HAR, VCR and AWS API Gateway
  ([import/export](https://help.blazemeter.com/docs/guide/api-monitoring-importing-exporting-tests.html)).
- **CI:**
  - Trigger URLs need a paid plan.
  - `POST /radar/:trigger_id/batch` queues up to 50 runs.
  - A sample Python trigger script exists ([python-trigger-sample](https://github.com/StatesTitle/python-trigger-sample)),
    documented in the [CI docs](https://www.runscope.com/docs/api-testing/integrations).
  - No official GitHub Action was found (UNCONFIRMED).

### 1.5 Pricing

**Today** ([BlazeMeter API pricing](https://www.blazemeter.com/pricing/api)):

| Plan | Price | Requests per month | Team members |
|---|---|---|---|
| Small | $79/mo | 250K | 5 |
| Medium | $199/mo | 1M | 40 |
| Large | $599/mo | 5M | 50 |
| Unleashed | custom | not listed | not listed |

- All plans include 19 locations and schedules down to 1 minute, billed monthly.
- A Free Starter plan has 1,000 runs. Overage rates are UNCONFIRMED.

**Historical:**
- A free tier of 1 user and 25K requests per month was later removed
  ([free-for-dev](https://git.hackliberty.org/Git-Mirrors/free-for-dev/commit/a8297749b87379b0a3ee92376df117051fbb1b16)).
- A $49/mo Basic plan ([TrustRadius](https://www.trustradius.com/products/runscope/pricing)). Dates UNCONFIRMED.

### 1.6 What users loved and hated

Sources: [PeerSpot](https://www.peerspot.com/products/runscope-pros-and-cons) and
[Capterra](https://www.capterra.com/p/141990/Runscope/reviews/) (4.7 from 10 reviews).

**Loved:**
- plain JavaScript scripting;
- frequent schedules;
- pre-request and post-response scripts;
- environments with initial variables;
- variables passed between steps;
- alert integrations.

**Hated:**
- **tests can't be versioned or kept in Git;**
- repetitive manual setup;
- weak documentation;
- no file upload;
- no exact run time for a schedule;
- pausing in one environment started others;
- limited for complex cases;
- paid only;
- after the merger, separate team and workspace permissions, and paid teams reverted to Free in a 2024 incident
  ([incident](https://status.blazemeter.com/incidents/gm0cqwf8flpz)).

---

## 2. The market

**Alternatives:**

- **Checkly**
  - Closed source. Checks are TypeScript in `checkly.config.ts`, run with `checkly test`, `trigger` and `deploy`
    ([docs](https://www.checklyhq.com/docs/constructs/project/)).
  - Hosted runners. Hobby is $0 (10K API check runs, Slack); Starter $24; Team $64; API checks every 10 s
    ([pricing](https://www.checklyhq.com/pricing/)).
  - Alerts escalate after N runs or a time window, with reminders that stop on recovery
    ([alerts](https://www.checklyhq.com/docs/alerting-and-retries/alert-settings/)).
  - No Runscope importer ([import](https://www.checklyhq.com/docs/cli/checkly-import)).
- **Postman Monitors**
  - Closed source and hosted. Chained requests and scripts. A run times out at 10 minutes on Free, 15 on paid.
  - Slack every run, or after 3 failures plus the first success
    ([setup](https://learning.postman.com/docs/monitoring-your-api/setting-up-monitor)).
  - 1K requests per month on Free, 10K on Solo ($9) and Team ($19 per user) ([pricing](https://www.postman.com/pricing/)).
  - At most 300 monitors per team ([usage](https://learning.postman.com/docs/monitoring-your-api/monitor-usage/)).
  - The v6 importer accepted Runscope ([old docs](https://elispostman.github.io/docs/v6/postman/collections/data_formats));
    whether it still does is UNCONFIRMED.
- **Assertible:** closed and hosted, from $25/mo, with OpenAPI and Postman import and Slack
  ([listicler](https://listicler.com/tools/assertible); UNCONFIRMED).
- **Better Stack:** closed and hosted. Free tier of 10 monitors, 30-second checks, Terraform, Slack
  ([pricing](https://betterstack.com/pricing)).
- **APImetrics:** closed and hosted, from about $18–20/mo ([G2](https://www.g2.com/products/apimetrics/pricing);
  UNCONFIRMED).
- **Datadog Synthetic API tests:** closed and hosted, multistep, Terraform
  ([docs](https://docs.datadoghq.com/synthetics/api_tests/)). Pricing UNCONFIRMED.
- **Grafana Synthetic Monitoring:** hosted. HTTP and MultiHTTP checks every 10–3600 s, k6 scripts every minute or more
  ([checks](https://grafana.com/docs/grafana-cloud/testing/synthetic-monitoring/create-checks/checks/)). Free 100K runs,
  Pro $19 ([pricing](https://grafana.com/pricing/)).
- **Uptime Kuma:** MIT, self-hosted, configured in a UI. Over 90 notifiers, no multi-step checks
  ([GitHub](https://github.com/louislam/uptime-kuma)).
- **Gatus**
  - Apache-2.0. A YAML daemon with conditions such as `[STATUS] == 200`.
  - Alerts: `failure-threshold` (default 3), `success-threshold` (2), `send-on-resolved`.
  - Suites (alpha) chain steps through `[CONTEXT]`, but suites can't alert. No one-shot mode
    ([README](https://raw.githubusercontent.com/TwiN/gatus/master/README.md)).
- **Hurl:** Apache-2.0. A plain-text CLI with captures, asserts and JUnit output. No scheduler, no Slack
  ([hurl.dev](https://hurl.dev/)).
- **Bruno:** `bru run` writes JUnit ([docs](https://docs.bruno.com/bru-cli/builtInReporters)).
- **Step CI:** MPL-2.0. YAML, JSON or JS workflows; `stepci generate <openapi>`. No scheduler, no Slack
  ([docs](https://docs.stepci.com/)).
- **runn:** MIT. YAML runbooks with `steps[N]` and `test:`, validated against OpenAPI v3. No cron
  ([GitHub](https://github.com/k1LoW/runn)).
- **Tracetest:** MIT, trace-based. The status of its cloud service is UNCONFIRMED.
- **openstatus:** AGPL-3.0. A CLI with `--json`, Terraform, an **MCP server**, Slack and self-hosting. Hobby free with
  10-minute checks; Starter $30 ([openstatus.dev](https://www.openstatus.dev/)).

**No tool found has a maintained Runscope importer.**

**Scheduling in CI:**
- **GitHub Actions `schedule:`** ([docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)):
  - The minimum interval is 5 minutes.
  - Runs are delayed under load, especially at the top of the hour, and some queued jobs may be dropped.
  - Only the default branch runs schedules.
  - In public repos, schedules are disabled after 60 days without activity.
- **GitLab:** a schedule goes inactive if its owner is removed, frequency is capped per instance, and schedules should
  be staggered away from `0 * * * *` ([docs](https://docs.gitlab.com/ci/pipelines/schedules/)).
- **Kubernetes CronJob:** runs must be idempotent; `startingDeadlineSeconds` and `concurrencyPolicy: Forbid` apply
  ([docs](https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/)).
- **The lesson:** CI cron needs detection of missed runs (heartbeat-style). A Gatus external endpoint is one model.

**Slack:**
- Incoming webhooks are bound to one channel and can't edit or delete messages, and they don't return a timestamp to
  thread on ([webhooks](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks)).
- A bot token with `chat.postMessage` and `chat.update` can thread and edit
  ([chat.update](https://docs.slack.dev/reference/methods/chat.update)).
- The rate limit is about 1 message per second per channel ([limits](https://docs.slack.dev/apis/web-api/rate-limits)).
- Tools commonly alert after N failures (Gatus 3, Postman 3), send a recovered message (Gatus, Postman) and remind
  until recovery (Checkly).

**OpenAPI and drift:**
- Schemathesis (MIT) generates property tests ([CI](https://schemathesis.readthedocs.io/en/latest/guides/cicd/)).
- **Dredd was archived** on 2024-11-08 ([GitHub](https://github.com/apiaryio)).
- **Optic was archived** on 2026-01-12 after Atlassian acquired it ([GitHub](https://github.com/opticdev/optic),
  [dev.to](https://dev.to/flarecanary/optic-is-dead-what-now-for-api-drift-detection-2kb8)).
- Step CI `generate` builds workflows from a spec ([docs](https://docs.stepci.com/import/openapi.html)).
- runn validates live responses against OpenAPI.
- Postman generates collections from specs ([docs](https://learning.postman.com/docs/design-apis/specifications/generate-collections)).
- **Spec-drift monitoring in production is now largely unserved.**

**AI agents and monitors:**
- **Checkly MCP** (2026-06-25): `create-check`, `update-check`, `delete-check`, `trigger-checks`,
  `list-check-results`, alert channels, root-cause analysis ([tools](https://www.checklyhq.com/docs/ai/mcp-server/tools.md)).
- **Datadog MCP:** `get_synthetics_tests`, `edit_synthetics_tests`, `synthetics_test_wizard`
  ([tools](https://docs.datadoghq.com/mcp_server/tools.md)).
- **Better Stack MCP:** monitor and heartbeat CRUD, plus incident handling
  ([tools](https://betterstack.com/docs/getting-started/integrations/mcp/tools.md)).
- **openstatus** has an MCP server.

| Tool | Open source | Config format | Scheduler | Slack | Runscope import |
|---|---|---|---|---|---|
| Checkly | No | TS | Hosted | Yes | No |
| Postman Monitors | No | Collection JSON | Hosted / CLI | Yes | Old (UNCONFIRMED) |
| Better Stack | No | UI / Terraform | Hosted | Yes | No |
| Datadog Synthetics | No | UI / Terraform | Hosted | Yes | No |
| Grafana SM / k6 | k6 yes | Terraform / JS | Hosted | Via alerting | No |
| Uptime Kuma | MIT | UI | Self-hosted daemon | Yes | No |
| Gatus | Apache-2.0 | YAML | Self-hosted daemon | Yes | No |
| openstatus | AGPL-3.0 | Terraform / CLI | Hosted or self-hosted | Yes | No |
| Hurl | Apache-2.0 | `.hurl` | None | No | No |
| Step CI | MPL-2.0 | YAML / JSON / JS | None | No | No |
| runn | MIT | YAML | None | No | No |

---

## 3. How the feature fits stainlex (repo survey at `origin/main` and `origin/docs/p3-plans`)

**No monitoring, Slack or outbound-webhook code exists.**

**Building blocks to reuse:**
- `packages/openapi`: `IOpenApiServer`, security schemes, OAuth flows.
- `packages/sdk-model`: `IEnvironmentModel {name, baseUrl}`, `IClientModel` (environments, securitySchemes,
  `environmentVariablePrefix`, `retryPolicy`, `timeoutMs`), `IMethodModel` (`httpMethod`, `path`, `parameters`,
  `responseStatuses`, `examples`, `securityAlternatives`).
- `packages/conformance`: `IValueMatcher {equals?, present?, absent?, sameAs?, pattern?}` and `ValueMatcherService`.
  The scenario format has no step-to-step variables and scripts the server, not a live API.
- The `IClock` and `IRandom` ports in writer-kit.
- Diagnostics: new codes are added as rows in F4's table, then `tools/generate-diagnostic-catalogue.mjs` is re-run.
- `packages/repo/src/services/github-api-client.service.ts`: a `fetch` client with typed failures, the model for a
  Slack client.
- `apps/action`: the `ActionMode` enum, `IActionModeRunner`, and `templates/sync-workflow.yml` (hourly cron,
  `workflow_dispatch`, `concurrency`). This is the pattern for a monitor workflow.
- `apps/cli`: command classes with `register(program, commandRun)`. `later-phase-commands.constant.ts` holds stubs.
- The generated TypeScript SDK's conformance driver can dispatch `resource.method` calls, but its fetch guard only
  allows `.conformance.invalid` hosts.

**Constraints:**
- **P8** (local or the user's CI only; no hosted service or telemetry), D7 and the non-goal "a hosted SaaS". A monitor
  that runs in the customer's CI or on their server, calling their API and their Slack, complies. A hosted runner would
  need the pending P8 SaaS amendment.
- **D130 and F47** (phase 3) make `stainlex mcp` network-free, with acceptance 5 run offline. Monitor tools need an
  exception.
- **Non-goal:** not reading other vendors' configs (written for SDK generators).
- **F35:** "acceptance tests against real APIs" are out of scope there.
- **Numbering:** the next feature is F48 and the next decision D132; tasks 900 and up are free; a new F-page needs a
  spec-index row and its phase.
