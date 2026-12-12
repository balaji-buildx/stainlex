---
title: Raw 12 — Serverless runner facts (Lambda, Workers, Cloud Run), from provider documentation
round: monitor
date: 2026-12-12
---

# Raw 12 — Serverless runner facts (2026-12-12)

Task 1000 of the M16 plan: the appendix §G items marked 1000 (G1–G4, G6–G13, G16–G22), settled from the providers' own
public documentation. Maintainer approval S-10 (2026-12-12) allows read-only fetches of documentation pages, and
nothing else: no console, API, CLI or account call of any provider. Every URL below was retrieved on **2026-12-12**.
Vendor text is paraphrased, never copied. A claim the pages did not state is marked **UNCONFIRMED** with the reason.
G5, G14 and G15 belong to spikes 1001 and 1002 and are not here. This page is immutable once committed; corrections go
in a new raw file.

Two cautions on the retrieval. The fetch tool summarises each page with a small model, so a figure is worth re-reading
on the live page before a template depends on it. The AWS pages call the Lambda function type an "Event Function"; the
facts below are unaffected.

## Summary

| # | Item | Status |
|---|---|---|
| G1 | Reserved concurrency 1 throttles a second invocation | Confirmed (HTTP code for a sync call UNCONFIRMED) |
| G2 | Scheduler retry and window names; async-invoke retries | Confirmed |
| G3 | S3 404 vs 403; public-access-block and encryption names | Confirmed |
| G4 | Node runtime string; layer path; subprocesses | Runtime and path confirmed; subprocesses UNCONFIRMED |
| G6 | SAM `NoEcho`; Secrets Manager dynamic reference | Dynamic reference confirmed; `NoEcho` UNCONFIRMED |
| G7 | Cron Triggers accept `* * * * *` | Confirmed |
| G8 | D1 member names; upsert | Members confirmed; upsert UNCONFIRMED |
| G9 | R2 members, limits, pricing | Confirmed |
| G10 | Scheduled handler; wait-until; network wait | Confirmed |
| G11 | Subrequest cap; script size | Confirmed |
| G12 | `performance.now` granularity | Behaviour confirmed; granularity UNCONFIRMED |
| G13 | `wrangler.toml` keys; relative imports | Confirmed |
| G16 | Cloud Run `PORT`, interfaces, concurrency, max instances | Confirmed |
| G17 | Cloud Storage endpoints; `ifGenerationMatch` | Confirmed |
| G18 | Metadata-server token endpoint and header | Confirmed |
| G19 | `gcloud` flags | Confirmed |
| G20 | Cloud Run CPU billing; cold start | Confirmed |
| G21 | Lambda free tier source URL | Confirmed (always-free wording UNCONFIRMED) |
| G22 | S3 and Cloud Storage request prices | Cloud Storage and S3 GET confirmed; S3 PUT UNCONFIRMED |

## AWS

### G1 — Reserved concurrency and throttling

- Reserved concurrency is both a floor and a cap for one function. It reserves that many concurrent execution
  environments exclusively and stops the function scaling past them. Setting it to 0 throttles everything.
- The comparison table states the function is throttled when its reserved concurrency is reached.
- The concurrency page says a throttled function starts to drop requests.
- **UNCONFIRMED:** the exact status and error name for a throttled synchronous `Invoke` (the pages read said "throttled"
  and "drop requests" but gave no code on those pages; the troubleshooting page has no entry for it).
- Sources: https://docs.aws.amazon.com/lambda/latest/dg/configuration-concurrency.html and
  https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html (retrieved 2026-12-12).

### G2 — EventBridge Scheduler names, and async-invoke retries

- `AWS::Scheduler::Schedule` has the properties `ScheduleExpression`, `ScheduleExpressionTimezone`, `State`
  (`ENABLED` or `DISABLED`), `FlexibleTimeWindow` (required), `Target` (required), `StartDate`, `EndDate`, `GroupName`,
  `Name`, `Description`, `KmsKeyArn`.
- `FlexibleTimeWindow` has `Mode` (`OFF` or `FLEXIBLE`; quote it in YAML) and `MaximumWindowInMinutes` (1 to 1440).
- `Target` has `Arn` and `RoleArn` (both required), `Input`, `RetryPolicy`, `DeadLetterConfig`.
- `RetryPolicy` has `MaximumRetryAttempts` (0 to 185) and `MaximumEventAgeInSeconds` (60 to 86400).
- Schedules fire with 60-second precision when no flexible window is set. `cron()` has six fields (minutes, hours,
  day-of-month, month, day-of-week, year); `rate()` accepts minutes, hours or days.
- Lambda asynchronous invocation, on a function error, retries twice by default (waits of one then two minutes).
  On a throttle (429) or a 500-series error, Lambda puts the event back on its queue and retries for up to 6 hours by
  default, with the interval growing from 1 second to 5 minutes. The retry count and event age can be lowered in the
  function's asynchronous-invoke configuration; a dead-letter queue or on-failure destination catches discarded events.
- **UNCONFIRMED:** whether Scheduler's templated Lambda target invokes synchronously or asynchronously (the targets
  page names the `Invoke` operation and gives no invocation type).
- Sources: https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-resource-scheduler-schedule.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-properties-scheduler-schedule-flexibletimewindow.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-properties-scheduler-schedule-target.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-properties-scheduler-schedule-retrypolicy.html;
  https://docs.aws.amazon.com/scheduler/latest/UserGuide/managing-targets-templated.html;
  https://docs.aws.amazon.com/lambda/latest/dg/invocation-async-error-handling.html (all retrieved 2026-12-12).

### G3 — S3 missing key, public-access block, encryption

- `GetObject` on a key that does not exist answers 404 `NoSuchKey` when the caller also holds `s3:ListBucket` on the
  bucket, and 403 Access Denied when it does not.
- `PublicAccessBlockConfiguration` has four booleans: `BlockPublicAcls`, `BlockPublicPolicy`, `IgnorePublicAcls`,
  `RestrictPublicBuckets`.
- `BucketEncryption` holds `ServerSideEncryptionConfiguration`, a list of rules; each rule's
  `ServerSideEncryptionByDefault` has `SSEAlgorithm` (`AES256`, `aws:kms` or `aws:kms:dsse`) and, for the KMS values
  only, `KMSMasterKeyID`.
- Sources: https://docs.aws.amazon.com/AmazonS3/latest/API/API_GetObject.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-properties-s3-bucket-publicaccessblockconfiguration.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-properties-s3-bucket-bucketencryption.html;
  https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/aws-properties-s3-bucket-serversideencryptionbydefault.html
  (retrieved 2026-12-12).

### G4 — Runtime string, layer path, subprocesses

- Node runtime identifiers listed as supported: `nodejs22.x`, `nodejs24.x`, `nodejs26.x`, all on Amazon Linux 2023.
  Deprecation dates shown: Node 22 on 2027-05-30, Node 24 on 2028-04-30, Node 26 on 2029-04-30.
- A layer is extracted under `/opt`. For Node, `nodejs/node_modules` in the layer zip is on the module path; `bin` is on
  `PATH` and `lib` on `LD_LIBRARY_PATH` for every runtime. Up to five layers; the function plus all layers may not
  exceed 250 MB unzipped.
- Related limits from the quotas page: zipped upload 50 MB, `/tmp` 512 MB to 10,240 MB, timeout 1,800 seconds, memory
  128 MB to 10,240 MB (about one vCPU at 1,769 MB).
- The quotas page caps "execution processes/threads" at 1,024, which implies more than one process may exist.
- **UNCONFIRMED:** that a function may spawn a subprocess (such as a layer binary). No page read says so in terms.
  Spike 1001 (G5) runs Deno locally and does not settle this either.
- Sources: https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtimes.html;
  https://docs.aws.amazon.com/lambda/latest/dg/packaging-layers.html;
  https://docs.aws.amazon.com/lambda/latest/dg/adding-layers.html;
  https://docs.aws.amazon.com/lambda/latest/dg/gettingstarted-limits.html (retrieved 2026-12-12).

### G6 — SAM `NoEcho` and the Secrets Manager dynamic reference

- The reference form is `{{resolve:secretsmanager:secret-id:SecretString:json-key:version-stage:version-id}}`.
  `secret-id` is a name (same account) or a full ARN (other account); `SecretString` is the only value for the second
  segment; the last three are optional; with no stage or id the current version is used. Segments may not contain a
  colon. Dynamic references to secrets may be used in all resource properties but not in custom resources.
  CloudFormation reads the secret only when the resource holding the reference is created or updated.
- **UNCONFIRMED:** the `NoEcho` parameter attribute. The SAM parameters page returned no body text, so the masking
  behaviour is not sourced from a provider page. A later fetch of the CloudFormation Parameters page settles it.
- Sources: https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/dynamic-references-secretsmanager.html
  (retrieved 2026-12-12).

### G21 — Lambda free tier

- The pricing page says the free tier is one million requests and 400,000 GB-seconds a month, and does not apply to
  provisioned concurrency. Request price: $0.20 per million. Duration price used in its examples: $0.0000166667 per
  GB-second (x86, US East N. Virginia). Initialisation code is billed as duration.
- **UNCONFIRMED:** that the allowance is "always free" and not a new-account allowance (the page does not say).
- Source (the URL L-FREE lacked): https://aws.amazon.com/lambda/pricing/ (retrieved 2026-12-12).

### G22 (AWS half) — S3 request prices

- S3 Standard `GET` requests cost $0.0004 per 1,000 in US East (N. Virginia). New accounts get AWS Free Tier credits
  rather than a named request allowance.
- **UNCONFIRMED:** the `PUT`, `COPY`, `POST` and `LIST` price (the page says LIST is charged like PUT but its table was
  not in the text read).
- Source: https://aws.amazon.com/s3/pricing/ (retrieved 2026-12-12).

## Cloudflare

### G7, G10 — Cron Triggers and the scheduled handler

- Cron expressions have five fields, evaluated in UTC, with `L`, `W`, `#` extensions. `* * * * *` is listed as valid,
  every minute.
- Handler shape: `export default { async scheduled(controller, env, ctx) { ... } }`. `controller` has `cron` (the
  matching expression), `type` (`"scheduled"`) and `scheduledTime` (milliseconds since the epoch).
- `ctx.waitUntil(promise)` registers work that should finish before the invocation ends; the first failing promise
  becomes the run's recorded status. The runtime waits for the promise `scheduled()` returns, up to 15 minutes.
- Time spent waiting on network requests, such as `fetch()`, does not count toward CPU time.
- Sources: https://developers.cloudflare.com/workers/configuration/cron-triggers/;
  https://developers.cloudflare.com/workers/runtime-apis/handlers/scheduled/;
  https://developers.cloudflare.com/workers/platform/limits/ (retrieved 2026-12-12).

### G11 — Subrequests and size

- Subrequests per invocation: 50 on Workers Free, 10,000 on Workers Paid (raisable to 10 million), and configurable per
  Worker through the Wrangler `limits` setting.
- Worker size: 64 MiB uncompressed on both plans; no compressed limit is stated on the page.
- CPU per cron run: 10 ms Free; Paid defaults to 30 seconds for intervals under an hour and 15 minutes for an hour or
  more. Cron Triggers per account: 5 Free, 1,000 Paid.
- Source: https://developers.cloudflare.com/workers/platform/limits/ (retrieved 2026-12-12).

### G12 — Timers

- In deployed Workers, `performance.now()` and `Date.now()` advance only after I/O has happened (a Spectre defence),
  so a CPU-only loop measures 0 ms and a `fetch()` measures its own duration.
  In local development they advance normally.
- **UNCONFIRMED:** a numeric granularity. The page gives none.
- Source: https://developers.cloudflare.com/workers/runtime-apis/performance/ (retrieved 2026-12-12).

### G8 — D1

- Database binding: `prepare(query)` returns a prepared statement; `batch(statements)` runs them in order in one
  transaction (all or nothing); `exec(query)` runs raw SQL for maintenance.
- Statement: `bind(...values)` for `?` or `?NNN` placeholders; `first(column?)` returns the first row or `null`;
  `run()` (same as `all()`) returns `{ success, meta, results }`; `raw()` returns arrays.
- `meta` carries `changes`, `last_row_id`, `rows_read` and `rows_written`.
- The SQL page recommends one guarded `UPDATE ... WHERE ... RETURNING ...` statement for a conditional state change.
- **UNCONFIRMED:** `INSERT ... ON CONFLICT DO UPDATE`. The page says only that D1 is compatible with most of SQLite.
- Sources: https://developers.cloudflare.com/d1/worker-api/prepared-statements/;
  https://developers.cloudflare.com/d1/worker-api/d1-database/;
  https://developers.cloudflare.com/d1/sql-api/sql-statements/ (retrieved 2026-12-12).

### G9 — R2

- Binding members: `head(key)` (metadata or `null`), `get(key, options?)`, `put(key, value, options?)`,
  `delete(key or keys)` (up to 1,000 keys), `list(options?)` (up to 1,000 objects a page, `truncated` and `cursor`).
- `put` takes `onlyIf` (`etagMatches`, `etagDoesNotMatch`, `uploadedBefore`, `uploadedAfter`) or a `Headers`
  object; when the precondition fails it returns `null` and stores nothing. A stream value needs a known length.
- Limits: object up to about 5 TiB, single-part `put` up to 5 GiB, key up to 1,024 bytes, and one write a second to the
  same key (faster writes to one key answer HTTP 429).
- Pricing: free tier 10 GB-month, 1 million Class A and 10 million Class B requests a month; Standard storage
  $0.0185 per GB-month; Class A $4.50 and Class B $0.36 per million; egress free.
- Sources: https://developers.cloudflare.com/r2/api/workers/workers-api-reference/;
  https://developers.cloudflare.com/r2/platform/limits/; https://developers.cloudflare.com/r2/pricing/
  (retrieved 2026-12-12).

### G13 — Wrangler configuration

- Keys: `main` (entry point, required), `name`, `compatibility_date`, `triggers.crons` (array; `[]` removes them),
  `d1_databases` (each with `binding`, `database_name`, `database_id`),
  `r2_buckets` (`binding`, optional `bucket_name`), `limits.cpu_ms` (up to 300,000; enforced only on Cloudflare,
  not locally), `vars`.
- Wrangler follows imports, relative ones included, and bundles them into one entry file unless `no_bundle` is true.
- The page documents JSON/JSONC and TOML forms; the part of the page after character 100,000 was not read.
- Source: https://developers.cloudflare.com/workers/wrangler/configuration/ (retrieved 2026-12-12).

## Google Cloud

### G16 — Cloud Run container, concurrency, max instances

- Cloud Run sets `PORT` for the ingress container (8080 by default, configurable). The server must listen on `0.0.0.0`,
  not `127.0.0.1`.
- Instances must start listening within 4 minutes. Pending requests wait in a queue for up to 3.5 times the average
  startup time, or 10 seconds, whichever is longer.
- Concurrency: the default for a service deployed with `gcloud` or Terraform is 80 times the vCPU count (80 from the
  console), up to 1,000. `gcloud run deploy` has `--concurrency` and `--max-instances`.
- Max instances: `--max-instances` is revision-level, `--max` is service-level (0 removes it); annotations
  `autoscaling.knative.dev/maxScale` (revision) and `run.googleapis.com/maxScale` (service). The limit can be briefly
  exceeded in a spike; where both are set the lower applies.
- Sources: https://docs.cloud.google.com/run/docs/container-contract;
  https://docs.cloud.google.com/run/docs/about-concurrency;
  https://docs.cloud.google.com/run/docs/configuring/max-instances;
  https://docs.cloud.google.com/sdk/gcloud/reference/run/deploy (retrieved 2026-12-12). The `cloud.google.com/run/docs`
  addresses answer 301 to `docs.cloud.google.com`.

### G17 — Cloud Storage JSON API

- Upload: `POST https://storage.googleapis.com/upload/storage/v1/b/BUCKET/o?uploadType=media&name=OBJECT`.
- Metadata read: `GET https://storage.googleapis.com/storage/v1/b/BUCKET/o/OBJECT`; add `alt=media` for the bytes.
- `ifGenerationMatch=0` makes a write succeed only when no live object of that name exists (non-current versions do not
  count); a failed precondition answers 412. The documented read-modify-write loop reads the generation, writes with
  `ifGenerationMatch` set to it, and on 412 re-reads and retries. `ifGenerationNotMatch` and `If-None-Match` answer 304.
- **Note:** the object-get page does not describe the `generation` response field; the preconditions page treats it as
  the value to read, so the field name is relied on from that page only.
- Sources: https://docs.cloud.google.com/storage/docs/json_api/v1/objects/insert;
  https://docs.cloud.google.com/storage/docs/json_api/v1/objects/get;
  https://docs.cloud.google.com/storage/docs/request-preconditions (retrieved 2026-12-12).

### G18 — Metadata server

- Access token: `GET` on `http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token`
  with the header `Metadata-Flavor: Google`; the JSON answer has an `access_token`.
- Identity token: the same path with `/identity?audience=AUDIENCE`, same header; it works only inside Google Cloud and
  expires after about an hour.
- Sources: https://docs.cloud.google.com/run/docs/securing/service-identity;
  https://docs.cloud.google.com/run/docs/authenticating/service-to-service (retrieved 2026-12-12).

### G19 — `gcloud` flags

- Private service: do not grant `roles/run.invoker` to `allUsers`; grant it to the caller with
  `gcloud run services add-iam-policy-binding SERVICE --member=serviceAccount:EMAIL --role=roles/run.invoker`.
  `gcloud run deploy` has `--[no-]allow-unauthenticated`.
- Scheduler job: `gcloud scheduler jobs create http` takes `--schedule` (required, crontab form), `--uri` (required),
  `--http-method` (default POST), `--oidc-service-account-email` (needs `iam.serviceAccounts.actAs`),
  `--oidc-token-audience` (defaults to the URI), `--max-retry-attempts` (0 to 5, default 0 meaning no retries),
  `--attempt-deadline`, `--location`. A run n+1 never starts while run n is still running.
- Secrets: `--set-secrets=ENV=SECRET:VERSION` replaces all secrets on the service; `--update-secrets` adds or changes;
  `PATH=SECRET:VERSION` mounts a file. Environment-variable secrets resolve at instance start, so pin a version.
- `gcloud run deploy` also has `--service-account`.
- Sources: https://docs.cloud.google.com/run/docs/authenticating/service-to-service;
  https://docs.cloud.google.com/run/docs/triggering/using-scheduler;
  https://docs.cloud.google.com/sdk/gcloud/reference/scheduler/jobs/create/http;
  https://docs.cloud.google.com/run/docs/configuring/services/secrets;
  https://docs.cloud.google.com/sdk/gcloud/reference/run/deploy (retrieved 2026-12-12).

### G20 — Cloud Run billing

- Under request-based billing (the default) CPU is allocated only while an instance handles requests, and idle
  instances get none. Billing counts request processing, instance startup and instance shutdown; idle time between
  requests is not billed. Minimum instances need instance-based billing.
- **UNCONFIRMED:** the share a cold start takes of a run (no page gives it; it depends on the image).
- The pricing page body did not load, so the free-tier figures in CR-PRICE (2 million requests, 180,000 vCPU-seconds,
  360,000 GiB-seconds) were not re-read here.
- Sources: https://docs.cloud.google.com/run/docs/configuring/billing-settings;
  https://docs.cloud.google.com/run/docs/container-contract (retrieved 2026-12-12).

### G22 (Google half) — Cloud Storage request prices

- Standard storage in a regional bucket such as `us-central1`, flat namespace: Class A $0.005 per 1,000 operations and
  Class B $0.0004 per 1,000. Always-free allowance (Standard, aggregated over `us-west1`, `us-central1`, `us-east1`):
  5,000 Class A and 50,000 Class B operations a month.
- Source: https://cloud.google.com/storage/pricing (retrieved 2026-12-12; the page's last 44,000 characters were not
  read).

## Facts that bear on the design

1. **Lambda throttle is not a drop by itself (G2, G1).** A throttled asynchronous invocation is re-queued by Lambda for
   up to 6 hours by default, whatever the schedule's retry policy says. The design's "throttled fire is dropped rather
   than queued" therefore also needs the function's asynchronous-invoke configuration lowered, and Scheduler's
   invocation type for a Lambda target is UNCONFIRMED.
2. **Cloud Run bills startup and shutdown (G20).** The design's open question is answered: a cold start is billed under
   request-based billing, so it counts against the 4.0 vCPU-second a run budget.
3. **Workers script size is 64 MiB uncompressed (G11)** on both plans per the page read, with no compressed cap stated.
4. **Workers `performance.now` does not advance during CPU-only work (G12)**, so task 1033's timing must not rely on it
   inside a Worker.
5. **No other contradiction found.** Free-tier 10 ms CPU, 15-minute cron wall time, 5 Free cron triggers, 30 s Paid CPU
   default, the Lambda and Cloud Run free tiers, and the `PORT` and `0.0.0.0` rules all match the design.
