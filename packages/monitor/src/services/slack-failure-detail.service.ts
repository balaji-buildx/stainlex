import { maxSlackFailedAssertions } from '../constants/slack-message.constant.js';
import { matchesSchemaDescription } from '../constants/monitor-defaults.constant.js';
import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { IMonitorAssertionResult } from '../interfaces/i-monitor-assertion-result.js';
import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';

const codeFence = '```';

/**
 * Writes the text of a failed check's Slack card: where it failed, what did not hold and what came back (appendix
 * B.2, now the card's `text`).
 */
export class SlackFailureDetailService {
  /**
   * Renders the failure detail of one check.
   *
   * @remarks
   * The first failed step is the one that ended the attempt. A skipped check, or a failed one with no failed step
   * recorded, gets one line saying so. The response excerpt arrives already cut to 500 characters.
   *
   * @param check - the failed or skipped check.
   * @returns LF-separated mrkdwn: the headline, one `•` line per failed assertion (at most 5) or the failure, the
   *   response line and the excerpt in a code block.
   */
  render(check: IMonitorCheckResult): string {
    const step = check.steps.find((candidate) => candidate.status === MonitorStepStatus.failed);
    if (step === undefined) {
      const reason =
        check.status === MonitorCheckStatus.skipped ? 'was skipped' : 'failed before any step ran';
      return `*${check.name}* ${reason}`;
    }
    const headline = `*${check.name}* failed at step ${step.index} of ${check.steps.length}: ${step.label} (attempt ${check.attempts} of ${check.maxAttempts})`;
    return [headline, ...this.listEvidence(step)].join('\n');
  }

  /** The bullet lines, the response line and the excerpt block of a failed step. */
  private listEvidence(step: IMonitorStepResult): string[] {
    const lines = step.assertions
      .filter((assertion) => assertion.status === MonitorStepStatus.failed)
      .slice(0, maxSlackFailedAssertions)
      .map((assertion) => this.describeAssertion(assertion));
    if (step.failure !== null) {
      lines.unshift(`• ${step.failure.kind}: ${step.failure.reason}`);
    }
    if (step.response !== null) {
      lines.push(`• Response: ${step.response.status} in ${step.response.timeMs} ms`);
      if (step.response.excerpt !== '') {
        lines.push(codeFence, step.response.excerpt, codeFence);
      }
    }
    return lines;
  }

  /** One failed assertion: `matchesSchema` names its first error; any other shows expected and actual. */
  private describeAssertion(assertion: IMonitorAssertionResult): string {
    if (assertion.description === matchesSchemaDescription) {
      return `• \`${assertion.description}\`: ${assertion.actual}`;
    }
    return `• \`${assertion.description}\`: expected \`${assertion.expected}\`, got \`${assertion.actual}\``;
  }
}
