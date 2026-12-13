---
title: stainlex monitor on a serverless runner, a guide for AI agents
---
# stainlex monitor on a serverless runner

This page extends the [monitor guide](monitor.md) section 7. It covers running the checks on AWS Lambda, Cloudflare
Workers or GCP Cloud Run instead of CI or the daemon. Every provider figure cites `design §n` (the
[M16 design](../../wiki/07-implementation/phase-3/m16-serverless-runners-design-v1.md)) or `raw 12 Gn` (the
[provider facts](../../wiki/99-method/raw/12-serverless-runner-facts.md)), or says UNCONFIRMED.

To keep watching when your production cloud is down, run the checks on another provider: AWS Lambda, Cloudflare Workers
or GCP Cloud Run. stainlex only writes the files; **you run every deploy command** with your own credentials (it never
deploys, hosts or phones home). See [Run your monitor off your production cloud](monitor-off-production-cloud.md), which holds the walk-through, costs and sources.

```sh
stainlex monitor bundle --target aws-lambda
stainlex monitor bundle --target cloudflare-workers
stainlex monitor init --target aws-lambda
stainlex monitor init --target cloudflare-workers
stainlex monitor init --target gcp-cloud-run
stainlex monitor serve --state gs://my-bucket/monitor-state.json --report-prefix gs://my-bucket/reports
```

`bundle` writes a deployable directory (`--out <dir>`); `init --target` (alias `--ci`) writes the deploy files.
Cloud Run needs no bundle: its image runs `monitor serve`, which answers `POST /run`.

| | AWS Lambda | Cloudflare Workers | GCP Cloud Run |
|---|---|---|---|
| Scripts | yes, in a Linux x64 Deno layer | no: `monitor bundle` refuses them | yes, Deno in the image |
| Secrets | masked SAM parameters become function variables | `wrangler secret put NAME` | Secret Manager, by name |
| No overlap | reserved concurrency 1, no retries, late fires dropped | a D1 lease | max instances 1, concurrency 1 |
| Needs | `sam validate` first; `stainlex monitor setup --platform linux-x64` before bundling | Paid plan, 30 s CPU (raw 12 G11); `STAINLEX_MONITOR_REPORT_BUCKET_NAME` names the R2 bucket on the card | private service, Cloud Scheduler OIDC, retries 0 (`monitor serve` answers 500 on a failed run); `STAINLEX_MONITOR_DEPLOY_*` inputs, so no environment name may start with that |

- **One-minute floor.** Each runner fires once a minute (design §4; Workers' floor UNCONFIRMED); a check's own
  `schedule` still rules. **`STAINLEX_MONITOR_ENVIRONMENT`** (optional) runs every check in one named environment, like `--environment`.
- **Refusals.** `monitor bundle` stops on a literal secret, on a check that needs the SDK model (`call:`, `matchesSchema`, a spec base URL) when it
  cannot be built, and on a bundle over the size cap (250 MB on Lambda, checked as 262,144,000 bytes; 64 MiB on
  Workers: design §6, raw 12 G11).
- **Lambda credentials.** The function's AWS credential variables are in its environment; checks read only the
  variables they name, and those values are hidden in Slack and reports.

## The serverless diagnostics

Errors fail the run (exit 1); warnings are reported and the run goes on. The rest of the `Monitor/*` codes are in the
monitor guide, section 9.

| Code | Severity | Fix |
|---|---|---|
| `Monitor/InitParameterIdCollision` | Error | Two environment names map to one SAM parameter id, or a name begins with `STAINLEX_MONITOR_DEPLOY_`. Rename one. |
| `Monitor/ApiModelUnavailable` | Error | A check needs the SDK model in its own environment and it could not be built. Pass `--spec` and `--config`, or run from the project. |
| `Monitor/BundleScriptUnsupported` | Error | The target cannot run a script: Workers has no Deno, and a Lambda bundle needs a Linux x64 Deno. Use Lambda with one, Cloud Run, or CI. |
| `Monitor/BundleTooLarge` | Error | The bundle is over the target's size cap. Remove checks or the Deno layer. |
| `Monitor/DenoPlatformUnsupported` | Error | `monitor setup --platform` names a machine with no pinned Deno. Use one of the platforms the command lists. |
| `Monitor/DenoDownloadMismatch` | Error | The Deno archive's SHA-256 differs from the pin, so nothing was written. Run `monitor setup` again; if it repeats, report it. |
| `Monitor/DenoLibraryMismatch` | Error | The pinned script libraries failed their checksums or lock. Nothing was written; run `monitor setup` again. |
| `Monitor/DenoSetupFailed` | Error | Deno could not be downloaded, unpacked or run to cache the libraries. The message names the cause; fix it and run `monitor setup` again. |
| `Monitor/BundleRuntimeMissing` | Error | The prebuilt runtime is missing from the CLI install. Reinstall stainlex. |
| `Monitor/RunLeaseHeld` | Warning | Workers: another run holds the lease. This run did nothing; it frees itself. |
| `Monitor/StateConflict` | Warning | Cloud Run: the state changed while the run was going. The state was kept; the report and Slack stand. |
| `Monitor/StateUnwritable` | Error | The state store could not be written. Check the bucket or database and its permissions. |

A runner that stops sends nothing, so also read "Watch the watcher" in the walk-through page.
