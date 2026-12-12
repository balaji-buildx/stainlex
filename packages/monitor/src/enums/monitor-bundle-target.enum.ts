import { MonitorRunnerTarget } from './monitor-runner-target.enum.js';

/**
 * What `monitor bundle --target` builds a deployable bundle for (F48, M16 design §6): the two serverless runners that
 * cannot install the CLI. Cloud Run needs no bundle, its image holds the CLI. Each value is the `monitor init --target`
 * value of the same runner, so the two commands take one spelling.
 */
export enum MonitorBundleTarget {
  /** An AWS Lambda function, with a Deno layer when a check has a script. */
  awsLambda = MonitorRunnerTarget.awsLambda,
  /** A Cloudflare Worker; scripts are refused. */
  cloudflareWorkers = MonitorRunnerTarget.cloudflareWorkers,
}
