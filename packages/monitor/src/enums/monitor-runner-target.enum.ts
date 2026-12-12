/**
 * What `monitor init --target` writes deploy files for (F48, design §3.4, appendix §G; M16 decision S-2): the two CI
 * systems that run `monitor run --due` on a schedule, and the three serverless runners.
 */
export enum MonitorRunnerTarget {
  /** A GitHub Actions workflow, `.github/workflows/stainlex-monitor.yml`. */
  github = 'github',
  /** A GitLab CI job to paste into `.gitlab-ci.yml`. */
  gitlab = 'gitlab',
  /** An AWS Lambda function: a SAM `template.yaml`. */
  awsLambda = 'aws-lambda',
  /** A Cloudflare Worker: `wrangler.toml` and the D1 schema. */
  cloudflareWorkers = 'cloudflare-workers',
  /** A Google Cloud Run service: `service.yaml`, the deploy script and the Dockerfile. */
  gcpCloudRun = 'gcp-cloud-run',
}
