---
title: The M16 serverless runners proof (v1)
version: 1
status: draft 2026-12-12
milestone: M16
---

# The M16 serverless runners proof (v1)

This page ties each acceptance row of the M16 design to the test that proves it, the commit that merged it and the date
it was verified. A row that has not run here is marked "not yet run", never passed. It follows the shape of the
[M15 monitor proof](m15-monitor-proof-v1.md).

Source of the rows: [appendix §F](m16-serverless-runners-design-appendix-v1.md) of the
[M16 design](m16-serverless-runners-design-v1.md). Every run below is dated 2026-12-12. Commit SHAs are the merge
commits into `m13-monitor` recorded in the build ledger. Projects are the vitest projects: `unit`, and `unit-process`
(the specs in `processSpecs` in `vitest.config.ts`, run one file at a time).

## Acceptance rows

Test names are verbatim from the spec files. Files are under `apps/cli/src/services/` unless a path says otherwise.

| Runner | Test | File | Project | Merge commit | Result |
|---|---|---|---|---|---|
| shared | `it('runs a request check from an in-memory file source without touching the disk')` (1008) | `packages/monitor/src/run-monitor-once.function.spec.ts` | unit | afacf013 | Passed: inside the full unit runs (see Verification runs). |
| shared | `it('skips matchesSchema, never passes, when the schema was not pre-compiled')` (1006) | `packages/monitor/src/services/precompiled.validator-source.spec.ts` | unit | 79b96622 | Passed: inside the full unit runs. |
| AWS | `m16-aws-acceptance-1` (1023) | `aws-lambda.acceptance.spec.ts` | unit | f309f82f | Passed. |
| AWS | `m16-aws-acceptance-2` (1023) | `aws-lambda.deno.acceptance.spec.ts` | unit-process | f309f82f | **Not yet run here: proves on Linux x64, non-root CI (`pnpm seed:deno` first).** Skipped on Windows. |
| AWS | `m16-aws-acceptance-3` (1023) | `aws-lambda.acceptance.spec.ts` | unit | f309f82f | Passed. |
| Workers | `m16-workers-acceptance-1` (1033) | `cloudflare-workers.acceptance.spec.ts` | unit | 89128119 | Passed. |
| Workers | `m16-workers-acceptance-2` (1033) | `cloudflare-workers.acceptance.spec.ts` | unit | 89128119 | Passed. |
| Workers | `m16-workers-acceptance-3` (1033) | `cloudflare-workers.acceptance.spec.ts` | unit | 89128119 | Passed. |
| Workers | `m16-workers-acceptance-4` (1033) | `cloudflare-workers.acceptance.spec.ts` | unit | 89128119 | Passed. |
| Cloud Run | `m16-cloud-run-acceptance-1: POST /run twice: failure then recovered, the generation advanced` (1043) | `cli-program.monitor-serve.spec.ts` | unit-process | 719b63ba | Passed. |
| Cloud Run | `m16-cloud-run-acceptance-2: a second POST /run answers 429; a changed generation gives StateConflict and no overwrite` (1043) | `cli-program.monitor-serve.spec.ts` | unit-process | 719b63ba | Passed. |
| Cloud Run | `m16-cloud-run-acceptance-3: a scripted check and a matchesSchema check pass through monitor serve` (1043) | `cli-program.monitor-serve.spec.ts` | unit-process | 719b63ba | Passed on Windows, with the host's seeded Deno (the test skips when Deno is not seeded). |
| all (P3) | `it('writes the same bytes on two runs')` for `bundle` (1011) | `packages/monitor/src/services/monitor-bundle.service.spec.ts` | unit | 543b51c2 | Passed: inside the full unit runs. |
| all (P3) | `it('writes the same bytes twice')` for `init --target` (1012) | `packages/monitor/src/services/monitor-init-target.spec.ts` | unit | 2ee57977 | Passed: inside the full unit runs. |
| all (P3) | `it('writes the same bytes on two runs')`, AWS template (1022) | `packages/monitor/src/services/aws-lambda-template.spec.ts` | unit | 9d28455e | Passed: inside the full unit runs. |
| all (P3) | `it('writes the same bytes on two runs')`, Cloudflare template (1032) | `packages/monitor/src/services/cloudflare-template.spec.ts` | unit | cd54cc9f | Passed: inside the full unit runs. |
| all (P3) | `it('writes the same bytes on two runs')`, GCP template (1042) | `packages/monitor/src/services/gcp-template.spec.ts` | unit | 57e103c1 | Passed: inside the full unit runs. |

Rows of §F: 17 test rows above (the P3 row of §F expands to five, one for `bundle` and one for each of the four
`init --target` templates). Proven: 16. Not yet run here: 1 (`m16-aws-acceptance-2`).

"Passed: inside the full unit runs" means the test is part of the unit run recorded below, which finished with no
failure. The ledger does not record these tests one by one.

### Per-test proof lines

From the task reports (1023, 1033, 1043).

- **m16-aws-acceptance-1.** The real bundle for `aws-lambda`; the bundled `function/index.mjs` is the handler under
  test, against a local path-style S3 fake (`AWS_ENDPOINT_URL_S3`). Two handler calls at 10:00:00Z and 10:01:00Z
  against a target answering 500 then 200. The first call gave `{checks:1, failed:1, messagesSent:1}`, the second
  `{checks:1, failed:0, messagesSent:1}`. Slack got exactly two cards: failure, then recovered. The bucket holds
  `monitor-state.json` and two report objects named by time. The stored state parses as passed, `lastRunAt`
  2026-12-12T10:01:00.000Z, no consecutive failures. `MONITOR_ENVIRONMENT=secondary` sent both requests to the
  secondary base URL and none to the primary.
- **m16-aws-acceptance-3.** A sentinel secret and the Slack webhook URL appear in no file of the bundle, in no
  `template.yaml` written by `monitor init --target aws-lambda`, and not in the stored state, the report objects or the
  Slack body. The sentinel was shown live (the target received it in the `authorization` header).
- **m16-aws-acceptance-2.** A scripted check through `DenoScriptSandbox` over the bundle's `layer/` layout
  (`layer/bin/deno`, `layer/deno-dir`, `layer/sandbox/runscope-shim.ts`), the layer made read-only with chmod. It is
  skipped with `describe.skipIf(!isLinuxX64 || isRoot)`: `monitor bundle` refuses a non-Linux-x64 Deno, and root
  ignores chmod. On this host it printed 1 test, 1 skipped. A throwaway Windows trial (not committed) ran the scripted
  check green over a non-writable `DENO_DIR`; it does not count as a pass of this row.
- **m16-workers-acceptance-1.** `scheduled()` twice over in-memory D1 and R2: failure card, then recovered card, one
  state row (content parsed), two R2 reports, the card linking `r2://<bucket>/reports/<time>.html`, the lease given
  back, `MONITOR_ENVIRONMENT` selecting the environment. The sentinel and the webhook URL are absent from D1, R2 and the
  console.
- **m16-workers-acceptance-2.** With a promise-gated target holding run 1, a second `scheduled()` logs
  `Monitor/RunLeaseHeld` once, sends no request, posts nothing and writes nothing to D1 or R2.
- **m16-workers-acceptance-3.** `index.mjs` and `monitor-data.mjs` hold no `node:` import or require, no `eval(` and no
  `new Function`.
- **m16-workers-acceptance-4.** A scripted check refuses the bundle with `Monitor/BundleScriptUnsupported`, nothing
  written.
- **m16-cloud-run-acceptance-1.** Two `POST /run` against the fake Cloud Storage with the clock 60 s apart. Run 1
  answered `{1,1,1,false}` with state failed; run 2 answered `{1,0,1,false}` with state passed. Slack got a Failed then
  a Recovered card. State writes carried `ifGenerationMatch` `['0', <generation>]`, so the generation advanced. Two
  report objects. The sentinel and webhook URL are absent from state, reports and bodies.
- **m16-cloud-run-acceptance-2.** A second `POST /run` during a run answered 429 and ran nothing (the target was hit
  once, gated on a promise, not a timer). A state object changed mid-run stayed byte-identical and the report holds
  `Monitor/StateConflict`.
- **m16-cloud-run-acceptance-3.** A scripted check and a `matchesSchema` check against the drift fixture both pass
  through `monitor serve`: `{2,0,0,false}`; the report holds the script log line.

`MONITOR_ENVIRONMENT` on Cloud Run is proved by the 1041 test "runs every check in the environment the deploy names"
(staging base URL hit, local not), in `cli-program.monitor-serve.spec.ts`.

## Verification runs

All on 2026-12-12, from the build ledger.

- Unit run at 89128119 (all provider lanes and 1033 merged): build and typecheck clean; 125 files, 1,155 tests passed,
  no errors. An earlier run at 5d54f680 showed one vitest-worker RPC timeout (`onTaskUpdate`), recorded as load from a
  concurrent agent; the quiet re-run at 89128119 is the one counted.
- Unit-process run at 5d54f680: 33 files, 271 passed, 1 skipped (the AWS Deno acceptance, Linux x64 non-root only).
  The Cloud Run Deno acceptance ran and passed in it.
- Determinism: the 36 fixtures are identical to the 33ae744a baseline manifest, checked after tasks 1008 (at afacf013),
  1009 (with 1012, at 1afe3ddf), 1011 (at 543b51c2), 1041 (with 1021, at aa409e42) and 1031 (at 5d54f680). Exit 0 each
  time. No M16 task touches SDK output.
- Lint and the diagnostics catalogue check (`--check`) were clean at those runs.
- `python tools/verify-wiki.py`: PASS (run for this page, see the task report).

## Workers CPU measurement

For [design §13 item 2](m16-serverless-runners-design-v1.md). **This is a stainlex measurement taken in Node, not a
Cloudflare Workers figure.**

- Test: `it("measures the run's CPU time in Node for 100 fixture checks")` in `cloudflare-workers.acceptance.spec.ts`
  (task 1033). It uses `process.cpuUsage()` and asserts only that 100 state rows exist; the figure is printed through
  vitest `annotate` (visible with `--reporter=verbose`).
- Result, three runs: 156, 187 and 124 ms of CPU for 100 checks (user about 110-170 ms, system 0-15 ms), wall about
  100-115 ms. That is about 124-187 ms.
- Host: Node 24.22.2, win32 x64, 13th Gen Intel i5-13450HX. The loopback target runs in the same process, so its work
  is included.
- What it does not show: the CPU of the Workers runtime (workerd), and the CPU of the real network wait, which Workers
  does not count. `performance.now` is not used inside the Worker because it only advances after I/O (raw 12, G12).
  Free Workers allow 10 ms of CPU per cron run and are not supported (the design's cost section).

## Rulings of 2026-12-12

Decided by the maintainer on 2026-12-12.

- **Environment per deploy.** Each runner deploy may pick one named environment through an optional per-deploy
  `MONITOR_ENVIRONMENT`, passed to the run as the CLI's `--env` is. Tested in 1021, 1031 and 1041. Under the rename
  below it becomes `STAINLEX_MONITOR_ENVIRONMENT`.
- **Names.** The env prefix becomes `STAINLEX_MONITOR_`. The D1 tables become `_stainlex_monitor_state` and
  `_stainlex_monitor_lease` (columns unchanged). The R2 binding becomes `STAINLEX_MONITOR_REPORT_BUCKET`, and the bucket
  name variable `STAINLEX_MONITOR_REPORT_BUCKET_NAME`. The deploy-script inputs `MONITOR_DEPLOY_*` become
  `STAINLEX_MONITOR_DEPLOY_*`, and `STAINLEX_RUNNER_INTERVAL` becomes `STAINLEX_MONITOR_RUNNER_INTERVAL`.
  `STAINLEX_TOOLCHAIN_DENO` and `STAINLEX_DENO_DIR` are unchanged.
- **The rename is not in the code yet.** The tests and names recorded above are the pre-rename names. A follow-up task
  (1060a) applies the rename before the gate, and the proof lines above stay valid for it.
- Other rulings of the day, in the ledger: every run writes the HTML report and the newest 20 per runner are kept
  (S-5 changed); each runner gets the IRunnerEnvironment port; Lambda has no run lease, only reserved concurrency 1,
  `MaximumRetryAttempts` 0 and a short `MaximumEventAgeInSeconds`.

## Open items awaiting the maintainer

1. **Names.** Rule on [the M16 names to confirm](m16-serverless-runners-names-to-confirm-v1.md) (about 130 names in 83
   rows, proposals only). The two naming rulings above are made; the rest of the page is open.
2. **S-decisions and UNCONFIRMED provider facts.** The plan assumed the recommendation of every S-decision (S-1 to
   S-11) when it was approved; S-5 was changed. The ledger does not record which two S-decisions remain open: not
   recorded. Provider facts still open, from [raw 12](../../99-method/raw/12-serverless-runner-facts.md): rows G1
   (the HTTP code of a throttled synchronous call), G4 (subprocesses on Lambda), G6 (`NoEcho`), G8 (D1
   `ON CONFLICT` upsert), G12 (`performance.now` granularity), G21 (the Lambda free tier being "always free") and G22
   (the S3 `PUT` price). Also marked UNCONFIRMED in the lanes: the Workers `compatibility_date` and `wrangler`
   resolving the relative `./monitor-data.mjs` import (G13; the S-11 fallback is a single concatenated file), three
   Cloud Storage calls beyond G17, four Cloud Run deploy fields, and whether Scheduler's Lambda target invokes
   synchronously.
3. **`sam validate`.** One run on the generated `template.yaml`. No SAM CLI is available in the build environment.
4. **Linux CI for `m16-aws-acceptance-2`.** Run it on Linux x64 as a non-root user after `pnpm seed:deno`, and confirm
   it ran and was not skipped. It does not prove Lambda's own read-only `/opt` mount; only a deployed function does.
5. **AWS credentials in the Lambda environment (optional).** Stripping the AWS credential variables is not done. They
   pass through to the run, as the CLI passes its process environment. Referenced `{{env}}` values are redacted and
   scripts are environment-isolated. Say if you want them stripped.
6. **`{{env.X}}` in an environment `baseUrl` is not expanded** at preflight. Appendix A.5 says nothing of expansion, so
   this is a gap by omission. The acceptance fixtures fill their base URLs into a scratch copy for this reason.
7. **Parked Minors**, from the ledger, none blocking:
   - a duplicated `pnpm seed:deno` hint in the bundle messages;
   - a check naming an environment that neither `environments.yml` nor the model has is still bundled (the run skips
     it with `EnvironmentUnknown`);
   - a file appearing between the pre-check and the exclusive write in `init` surfaces as `Monitor/ImportTargetExists`
     (import wording);
   - a throwing `monitor serve` answer handler is destroyed without a log line, and a non-Error rejection prints
     `undefined`;
   - the Workers scan's `process` pattern can match the word in a string, and an object key can be flagged (safe side);
   - the AWS acceptance S3 fake's unhandled promise path could hang instead of failing;
   - `buildStateDiagnostics` still says "treated as empty" after the access-failure rule;
   - a long comment line in `monitor-runners` `index.ts` and a long JSDoc line in `i-run-completion-scope.ts`;
   - a published CLI must ship `monitor-runners/dist/runtime` (carried to the publishing task, 992).
8. **Not covered by §F.** The newest-20 report retention is covered by the 1031 specs, not by an acceptance row.
