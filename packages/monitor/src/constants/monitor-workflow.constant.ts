import { MonitorRunnerTarget } from '../enums/monitor-runner-target.enum.js';
import type { IMonitorWorkflowTarget } from '../interfaces/i-monitor-workflow-target.js';

/**
 * The template files and default paths of each target (appendix §G; M16 design §7). Each template's name carries its
 * target's prefix; its default path is the name `init` writes it as.
 */
export const monitorWorkflowTargets: Readonly<Record<MonitorRunnerTarget, IMonitorWorkflowTarget>> =
  {
    [MonitorRunnerTarget.github]: {
      isServerless: false,
      files: [
        {
          templateFileName: 'github-monitor-workflow.yml',
          defaultPath: '.github/workflows/stainlex-monitor.yml',
        },
      ],
    },
    [MonitorRunnerTarget.gitlab]: {
      isServerless: false,
      files: [
        {
          templateFileName: 'gitlab-monitor-ci.yml',
          defaultPath: 'stainlex-monitor.gitlab-ci.yml',
        },
      ],
    },
    [MonitorRunnerTarget.awsLambda]: {
      isServerless: true,
      files: [{ templateFileName: 'aws-lambda-template.yaml', defaultPath: 'template.yaml' }],
    },
    [MonitorRunnerTarget.cloudflareWorkers]: {
      isServerless: true,
      files: [
        { templateFileName: 'cloudflare-wrangler.toml', defaultPath: 'wrangler.toml' },
        {
          templateFileName: 'cloudflare-monitor-d1-schema.sql',
          defaultPath: 'monitor-d1-schema.sql',
        },
      ],
    },
    [MonitorRunnerTarget.gcpCloudRun]: {
      isServerless: true,
      files: [
        { templateFileName: 'gcp-service.yaml', defaultPath: 'service.yaml' },
        { templateFileName: 'gcp-deploy-cloud-run.sh', defaultPath: 'deploy-cloud-run.sh' },
        { templateFileName: 'gcp-Dockerfile.cloud-run', defaultPath: 'Dockerfile.cloud-run' },
      ],
    },
  };

/** The slot every template has for the command that runs stainlex. */
export const installCommandSlot = '__INSTALL_COMMAND__';

/** The GitHub template's slot for the run step's `env:` block, as a comment line of its own, so the template stays valid YAML. */
export const environmentBlockSlot = '        # __ENVIRONMENT_BLOCK__';

/** The GitLab template's slot for the comment naming the CI variables the monitors read, as a comment line of its own, so the template stays valid YAML. */
export const environmentNoteSlot = '# __ENVIRONMENT_NOTE__';

/** The shortest schedule interval a CI workflow honours, in milliseconds: the workflow runs every five minutes. */
export const runnerMinimumIntervalMs = 300_000;

/**
 * The instant a cron schedule's interval is measured from. A fixed instant keeps `init` deterministic (P3); it is
 * exact for a regular cron and an approximation for an irregular one.
 */
export const cronIntervalReference = new Date(0);

/** The slot for the stainlex version, filled everywhere it appears: the serverless templates' install line, and the GitHub workflow's cache key. */
export const deployVersionSlot = '__STAINLEX_VERSION__';

/** The token a serverless template line carries where one environment name goes, inside a repeated block. */
export const deployEnvironmentNameSlot = '__ENVIRONMENT_NAME__';

/**
 * The token a serverless template line carries where an identifier made from one environment name goes, inside a
 * repeated block: the name with every character other than a letter or a digit removed. CloudFormation allows only
 * letters and digits in a parameter's logical id, so `CARDS_TOKEN` becomes `CARDSTOKEN`.
 */
export const deployEnvironmentParameterIdSlot = '__ENVIRONMENT_PARAMETER_ID__';

/**
 * The marker that opens a serverless template's repeated block, written on a line of its own (as a comment, so the
 * template stays valid in its language). The lines up to the end marker are repeated once per environment name.
 */
export const deployEnvironmentRepeatBegin = '__ENVIRONMENT_NAMES_BEGIN__';

/** The marker that closes a serverless template's repeated block, on a line of its own. */
export const deployEnvironmentRepeatEnd = '__ENVIRONMENT_NAMES_END__';

/**
 * The prefix a deploy script's own variables and substitution tokens carry. An environment name that starts with it
 * is refused, so no name can read or replace one of the script's own values.
 */
export const deployReservedNamePrefix = 'STAINLEX_MONITOR_DEPLOY_';
