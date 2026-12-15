---
title: Runscope mapping — field by field
status: draft 2026-12-10
---

# Runscope mapping — field by field

This page maps each Runscope (BlazeMeter API Monitoring) field to its [stainlex monitor](../02-spec/f48-stainlex-monitor.md)
equivalent, for `stainlex monitor import runscope`. Every row cites
[raw 10](../99-method/raw/10-monitor-research.md) or says UNCONFIRMED.

**Conversion column.**
- **exact:** converts with no change in behaviour.
- **with changes:** converts, and the report names what differs.
- **manual:** not converted. The report says what to do by hand.

**What the importer does with unsupported items.** It reports them. It never drops one silently
([P1](../01-principles/principles.md) in spirit). `runscope-import-report.md` has three lists: converted,
converted with changes, and needs attention. An item whose field or value is UNCONFIRMED is also listed there, with
the value found. The importer scans every imported literal (script source, request body, query, header and URL values, environment
values) for secret-shaped values: known key names, and token, JWT, high-entropy and `Bearer` shapes. Each match
becomes a `{{env.NAME}}` reference, is listed in the report under "secrets moved to env", and its value is never
written to any file (controller ruling, 2026-12-10). `--dry-run` writes nothing.

**Fixtures.** Rows marked UNCONFIRMED are checked against the synthetic fixtures first and the user's real exports
before the M15 close.

**Dated 2026-12-11: grades follow decision U-5(a).** The Conversion column below keeps the wording of 2026-12-10.
Grades are read by [design decision U-5(a)](../07-implementation/phase-3/m13-monitor-design-v1.md) (section 18): a
syntactic rewrite is exact, so a `property` to a JSONPath, `retry_on_failure` to `retries: 1`, a secret moved to
`{{env.NAME}}`, Basic auth to an `Authorization` header and a script that uses only the shim and the vendored
libraries all count as unchanged. A JSON `body` is exact only when `request.json` sends the same bytes (the body
re-serialises to itself and a content type is already set), otherwise it is with changes. "With changes" in the table
and in the report means a semantic change, such as a 30 s interval rounded up or a default weekly time. The Deno engine
difference is stated once, in the report's engine note, not per script. "Needs attention" is independent of the grade:
it lists every item with an action, such as a moved secret to set or an UNCONFIRMED name to confirm.

**Dated 2026-12-12: names confirmed by a real export.** A real Runscope export of 33 tests in two bucket files,
exported 2019-12-05 (`exported_at` 1575567199), from [github.com/alapanme/Runscope-Test-Export](https://github.com/alapanme/Runscope-Test-Export)
(no licence, so its files are read as evidence only and never copied into this repository), confirms these export
names: the comparisons `equal`, `equal_number`, `not_equal`, `contains`, `is_a_number`, `is_less_than` and `empty`;
the assertion sources `response_status`, `response_json`, `response_text` and `response_time`; Basic auth as
`{auth_type: "basic", username, password}`; and the subtest step keys `test_uuid`, `bucket_key`, `environment_uuid`,
`use_parent_environment` and `params`. It also shows `version` as the string `"1.0"`, `description` and
`trigger_token` as `null`, `assertions[].value` as `null` for `is_a_number` and `empty`, and `scripts` and
`before_scripts` entries as plain strings. Request steps also carry `auth.username` and `auth.password`, copies of
`auth`'s keys, which the importer accepts and does not read. 31 further public exports from 17 sources (fetched 2026-12-12; among them
the Okta SCIM suites in `okta/okta-developer-docs` and `oktadev/okta-scim-beta`, the `RapidSoftwareSolutions`
Marketplace packages, `postmanlabs/runscope-to-postman` and public gists; read as evidence, none copied here) add `not_empty`
(134 uses, `value: null`, mapped to `notEmpty`) and `has_value` (37 uses) to the confirmed comparisons, header values
written as a plain string as well as an array, a variable `name` of `null`, and `null` for `multipart_form`.
They also showed the secret scan moving benign values: JIRA body keys such as `propertyKey` and `fieldKey`, camel-case
URL path segments, image URLs and `{{random_int(1,20)}}`. The maintainer ruled (fix round 4, 2026-12-12) to keep
base detection for names: every name with `auth`, `token`, `secret`, `password`, `key`, `cookie`, `session` or
`signature` in it (and, from fix round 5, `pwd`, `passwd`, `passphrase` or `credential`) is secret whatever its value, so `propertyKey: comment-prop` and `merchantKey: abcdefgh` move too: a
false positive costs one environment variable, a miss leaks a secret. The entropy test (20 or more characters, no
whitespace, 4 bits per character) skips only URLs, whose query values are judged by parameter name, camel-case words
and whole template-function calls, so path segments, image URLs and `{{random_int(1,20)}}` stay. The gate spec plants these shapes and asserts none is written (F48 acceptance 7). Runscope's built-in template functions, of which only `random_int` is seen
(`{{random_int(1,20)}}`, `{{random_int(2,6)}}`), have no stainlex equivalent: check-file templates read only
`{{name}}` and `{{env.NAME}}`. The importer lists each call under "Needs attention" and grades the step manual (fix round 1: it
would send the call as text), saying to compute the value in a before script instead. The BlazeMeter test-detail spec
(<https://help.blazemeter.com/apidocs/api-monitoring/tests_test_detail.htm>, retrieved 2026-12-12) agrees that
`version` is `"1.0"`, `description` may be `null` and `exported_at` is in epoch seconds. Where
[raw 10](../99-method/raw/10-monitor-research.md) lists any of these names as UNCONFIRMED, this evidence supersedes
those rows; raw 10 itself is not edited. Every other UNCONFIRMED name below stays UNCONFIRMED. Which id `test_uuid` holds: in the
real export all 23 subtests name one test, `7df1d82b-…`, that is in neither file, so no `trigger_url` uuid of the
33 tests matches; the BlazeMeter test-detail spec shows a run's `test_uuid` equal to the test's `id` and different
from the uuid in its `trigger_url`. An export carries no `id`, so the importer matches `test_uuid` against both a
test's `id` (API pulls) and its `trigger_url` uuid; which one exports use stays UNCONFIRMED. Real exports write
`empty` and `not_empty`, where the synthetic fixtures guessed `is_empty` and `is_not_empty`; the importer reads both.

## 1. Steps

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `step_type: request` | `request` step | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `step_type: pause` | `pause` step. Runscope's limit is 1–180 s (guide) or 1–120 s (API reference), a conflict. A pause in range is the same wait (graded exact, 2026-12-12) | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `step_type: condition` | No equivalent in phase 1 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `step_type: subtest` | A `use: <check>` step (2026-12-12, the maintainer's ruling): the test's steps run inline in the caller's environment and variables. The target is the imported test whose `id` or `trigger_url` uuid is `test_uuid`; otherwise a stub check `runscope-test-<uuid>` is written, the subtest is graded manual (fix round 2: the check cannot run until the target is imported), and it is listed under "Subtest targets to import" with the fix (fix round 5): import the target test, then point each `use:` at the imported check's name, or replace the stub file with the imported check and set its `name:` to the stub's name (`use` finds a check by its `name:` field, not its file name). Importing the target in the same run or exporting the whole bucket may link it automatically, but the `test_uuid` to `id` or trigger-uuid match that relies on is UNCONFIRMED. The stub fails when run, at a step labelled `<stub> is a placeholder: import that test`. `result equal pass` and a `variables.<name>` read under the same name are kept; one read under another name becomes the `use` step's `variables` (`userEmail: "{{emailFromResponse}}"`, fix round 1), so the check runs unedited; another assertion is dropped with changes; `params`, scripts, another environment (`use_parent_environment: false`; with `true` the `environment_uuid` is read as not used, a reading of the field's name that is UNCONFIRMED, so a non-empty one is listed under "Needs attention" with the value found, graded exact, and an empty one is silent: fix rounds 4 and 5) or another variable shape are manual | with changes | [§1.2](../99-method/raw/10-monitor-research.md), real export |
| Conditional loop (at most 100 iterations or 11 minutes) | No equivalent in phase 1 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Ghost Inspector step | Not supported. It needs a connected account | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Newer steps: MCP, WebSocket, cURL, incoming request | Not supported in phase 1. A cURL step may be convertible to `request`; UNCONFIRMED | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `method`, `url` | `request.method`, `request.url` | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `headers` | `request.headers`. A value written as one string, not an array (seen in real exports), is read as one value | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `body` | `request.json` when the body parses as JSON, else `request.text` (the check file has no `body` key) | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `form`, `multipart_form` | `request` form and multipart bodies. File upload content is UNCONFIRMED | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `args` | `request.query`. The meaning of `args` is UNCONFIRMED | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `auth` | See section 7 | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `note` | A comment on the step | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `fragment`, `skipped` | UNCONFIRMED: the meaning is not documented in raw 10. Reported | manual | [§1.4](../99-method/raw/10-monitor-research.md) |

## 2. Assertion sources

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `response_status` (status code) | `status` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `response_json` (JSON body) | `json` with a JSONPath | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `response_time` | `responseTime` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Header | `header` | UNCONFIRMED enum name; maps by documented source name (`response_headers` is seen only in a converter's test fixture and a hand-written file; fix round 3) | [§1.2](../99-method/raw/10-monitor-research.md) |
| Text body | `text` | exact (`response_text`, confirmed 2026-12-12) | [§1.2](../99-method/raw/10-monitor-research.md), real export |
| Response size | `responseSize` | UNCONFIRMED enum name; maps by documented source name (`response_size` is seen only in a converter's test fixture; fix round 3) | [§1.2](../99-method/raw/10-monitor-research.md) |
| XML body | Reported unless M13 adds an XML source | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Any source name not listed above | Reported with the value found | manual | UNCONFIRMED |

`response_status`, `response_json` and `response_time` are confirmed as export enum names
([§1.2](../99-method/raw/10-monitor-research.md)), and `response_text` by real exports (dated note above).
`response_headers` and `response_size` appear only in `postmanlabs/runscope-to-postman` `test/runscope2.json`, a
converter's test fixture, and `response_headers` also in the hand-written `benjithompson/drivelink-demo`; under the
fix round 3 ruling (2026-12-12) that is not real-export evidence, so they stay UNCONFIRMED and flagged, though still
mapped. The XML source `response_xml` stays reported.

## 3. Comparison operators

The documented operators are in [§1.2](../99-method/raw/10-monitor-research.md). `equal`, `equal_number` and
`is_less_than_or_equal` are confirmed as export names by raw 10, and `not_equal`, `contains`, `is_a_number`,
`is_less_than`, `empty`, `not_empty` and `has_value` by real exports (dated note above). `does_not_contain`, `has_key`,
`is_greater_than` and `is_greater_than_or_equal` appear only in `postmanlabs/runscope-to-postman` `test/runscope2.json`,
a converter's test fixture; under the fix round 3 ruling (2026-12-12) they stay UNCONFIRMED, still mapped and flagged.
The other names are UNCONFIRMED too, so the importer
matches them by the documented operator and reports any name it does not recognise.

| Runscope operator | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| equals (`equal`) | `equals` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| equals (number) (`equal_number`) | `equals` on a number. A value that is one template (`"{{numberOfCardsExpected}}"`, seen in real exports) is kept, with changes: `equals` compares a JSON number in the response with a text value as numbers (fix round 3), but a JSON string or a header compares as text, where Runscope's `equal_number` may compare numbers (fix round 5). A string value counts as a number only by the runner's decimal rule, so `0x10` stays text | exact; a templated value with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| less than or equal (`is_less_than_or_equal`) | `lessThanOrEqual` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| not equals | `notEquals` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| empty, not empty | `empty`, `notEmpty` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| contains, not contains | `contains`, `notContains` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| has key, has value | `hasKey`, `hasValue` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| is null | `isNull` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| is a number | `isNumber` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| less than | `lessThan` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| greater than, greater than or equal | `greaterThan`, `greaterThanOrEqual` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Runscope has no schema check on a spec | `matchesSchema` (new in stainlex; nothing to import) | n/a | [§2](../99-method/raw/10-monitor-research.md) |

## 4. Extraction

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `variables[].source: response_json` | Extraction from a JSONPath | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Text body extraction, `response_text` (fix round 2, 2026-12-12; gist heitortsergent/d07b5ad3) | `from: text`, the whole body as text, a new extraction source | exact | real export |
| `variables[].property` | The JSONPath, header name or similar | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `variables[].name` | The variable name, used as `{{name}}`. A `null` or empty name (seen in real exports) is left out with changes: nothing could read it, so the check runs as before | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Other extraction sources (header, status) | Extraction from a header or the status. Enum names UNCONFIRMED | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `{{var}}` references | `{{var}}` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |

## 5. Environment fields

The full shape of an environment export is UNCONFIRMED: the example export has no environments
([§1.4](../99-method/raw/10-monitor-research.md)). The fields below come from the test detail API
([§1.2](../99-method/raw/10-monitor-research.md)). The bucket pull path reads environments through the API.

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Shared (bucket) and test-specific environments | Environments in the monitor config | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `parent_environment_id` | The shared environment is merged into the test one | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `initial_variables` | `environment` variables. A secret-shaped value becomes `{{env.NAME}}`, as in every other imported literal | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `retry_on_failure` | `retries` | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `stop_on_failure` | UNCONFIRMED behaviour. Reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `verify_ssl` | A per-check TLS option, if M13 adds one. Otherwise reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `preserve_cookies` | Reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `client_certificate` | Reported. The certificate is a secret and is never written | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `headers` | Environment-level request headers | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `auth` | See section 7 | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `regions`, `remote_agents` | See section 8 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `emails`, `webhooks`, `integrations` | See section 9 | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |

## 6. Scripts and libraries

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `scripts[].value` (step scripts) | Run in the Deno sandbox behind the Runscope shim | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `before_scripts` | Run before the request in the sandbox | with changes | [§1.4](../99-method/raw/10-monitor-research.md) |
| `script`, `pre_request_scripts`, `post_response_scripts` (environment and test level) | Run in the sandbox. Exact ordering is UNCONFIRMED | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| `script_library` and uploaded custom libraries | Reported. The importer cannot fetch uploaded code it was not given | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Underscore 1.13.6, Chai 4.3.8, Chai JSON-Schema, chai-fuzzy, Moment 2.29.4, CryptoJS 3.1.2, json2.js, marknote | Vendored in the sandbox where the licence allows. CryptoJS is crypto-js 4.2.0 with 3.1.2's PBKDF2 defaults for options a script leaves out (2026-12-15). Any not vendored is reported | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Engine "V8-compatible 3.28" | Deno. Language features differ, so a script may behave differently. Reported per script | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |

## 7. Auth

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Basic auth | A request header built from `{{env.NAME}}` values. Dated 2026-12-12: when the username or password holds a `{{…}}` template (a real export's `{{userEmail}}`), the step gets `request.basicAuth` with the templates, and the header is built at run time; literal credentials stay one `{{env.NAME}}` header, never written | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| OAuth 2.0 | Reported in phase 1. The token is fetched by an earlier `request` step and extracted | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| OAuth 1.0 | Not supported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Client certificates | Not supported in phase 1 | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Runscope API token (for `import runscope` pull) | `{{env.NAME}}`; read-only; never stored. The header form `Authorization: Bearer` is UNCONFIRMED | n/a | [§1.4](../99-method/raw/10-monitor-research.md) |

Credentials the importer finds in a file are never copied. They become `{{env.NAME}}` references and are listed in
the report.

## 8. Schedules and regions

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Interval schedules, 30 s to 1 day | `schedule.every`. The preset list is UNCONFIRMED. An interval under 1 minute needs a daemon that supports it, or is reported | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Weekly and monthly schedules | Converted to cron | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Cron schedule (UTC) | `schedule.cron` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| Schedule tied to an environment | The check's `environment` | exact | [§1.2](../99-method/raw/10-monitor-research.md) |
| `schedule_uuid` | Not kept | n/a | [§1.2](../99-method/raw/10-monitor-research.md) |
| 19 cloud regions | One location: where the check runs. Multi-region is a later phase | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| `remote_agents` (Radar Agents) | The daemon, run in the same network | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Pause per shared environment | Not converted. Reported | manual | [§1.2](../99-method/raw/10-monitor-research.md) |

## 9. Notifications and integrations

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| Slack integration (per test or per bucket) | The check's Slack route, pointed at the user's webhook in `{{env.NAME}}`. Runscope's own message content is UNCONFIRMED | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: all runs | `notify: every-run` | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: all failures | `notify: failures` | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: N consecutive failures at one location | Reported. Failure thresholds are a later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Email: back to passing | The "recovered" Slack message | with changes | [§1.3](../99-method/raw/10-monitor-research.md) |
| `emails{notify_on, notify_threshold, notify_all}` | Reported. Email is a later phase | manual | [§1.2](../99-method/raw/10-monitor-research.md) |
| Webhooks, advanced webhooks | Reported. Webhooks are a later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| PagerDuty, VictorOps, OpsGenie, ServiceNow | Reported. A later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Microsoft Teams (Preview) | Reported. A later phase | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Grove, Zapier | Reported | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Datadog, Splunk On-Call (historical) | Reported | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| HipChat, New Relic, Jira | UNCONFIRMED whether they still exist. Reported if found | manual | [§1.3](../99-method/raw/10-monitor-research.md) |
| Bucket-level pause that mutes all channels | Not converted | manual | [§1.3](../99-method/raw/10-monitor-research.md) |

## 10. Test-level fields

| Runscope field or value | stainlex monitor equivalent | Conversion | Source |
|---|---|---|---|
| `name` | The check `name` | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `description` | A comment on the check | exact | [§1.4](../99-method/raw/10-monitor-research.md) |
| `version`, `exported_at` | Recorded in the report only | n/a | [§1.4](../99-method/raw/10-monitor-research.md) |
| `trigger_url` | Not kept. `monitor run` replaces it | n/a | [§1.4](../99-method/raw/10-monitor-research.md) |
| `steps[]` | `steps` | see section 1 | [§1.4](../99-method/raw/10-monitor-research.md) |
| Bucket | A folder of check files under `monitors/` | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| Per-request timeout | `timeoutMs` per step. Runscope's value is UNCONFIRMED | with changes | [§1.2](../99-method/raw/10-monitor-research.md) |
| History retention, shareable result URLs | Not converted. UNCONFIRMED in Runscope | n/a | [§1.2](../99-method/raw/10-monitor-research.md) |
| Import formats other than native (Swagger, OpenAPI, Postman, HAR, VCR, AWS API Gateway) | Not read. Postman import is a later phase | manual | [§1.4](../99-method/raw/10-monitor-research.md) |

---

**See also:** [F48 — stainlex monitor](../02-spec/f48-stainlex-monitor.md) · [Migration overview](index.md)
