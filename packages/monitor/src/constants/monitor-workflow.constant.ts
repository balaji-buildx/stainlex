import { MonitorCiProvider } from '../enums/monitor-ci-provider.enum.js';
import type { IMonitorWorkflowTarget } from '../interfaces/i-monitor-workflow-target.js';

/** The template and default path of each CI provider (appendix §G). */
export const monitorWorkflowTargets: Readonly<Record<MonitorCiProvider, IMonitorWorkflowTarget>> = {
  [MonitorCiProvider.github]: {
    templateFileName: 'github-monitor-workflow.yml',
    defaultPath: '.github/workflows/stainlex-monitor.yml',
  },
  [MonitorCiProvider.gitlab]: {
    templateFileName: 'gitlab-monitor-ci.yml',
    defaultPath: 'stainlex-monitor.gitlab-ci.yml',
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
