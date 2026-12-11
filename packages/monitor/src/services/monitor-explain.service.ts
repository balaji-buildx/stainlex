import type { IDiagnostic } from '@stainlex/diagnostics';

import { AssertionSource } from '../enums/assertion-source.enum.js';
import { FailureClass } from '../enums/failure-class.enum.js';
import { MonitorCheckStatus } from '../enums/monitor-check-status.enum.js';
import { MonitorFailureKind } from '../enums/monitor-failure-kind.enum.js';
import { MonitorStepStatus } from '../enums/monitor-step-status.enum.js';
import type { ICheckExplanation } from '../interfaces/i-check-explanation.js';
import type { IMonitorAssertionResult } from '../interfaces/i-monitor-assertion-result.js';
import type { IMonitorCheckResult } from '../interfaces/i-monitor-check-result.js';
import type { IMonitorExplanation } from '../interfaces/i-monitor-explanation.js';
import type { IMonitorRunReport } from '../interfaces/i-monitor-run-report.js';
import type { IMonitorStepResult } from '../interfaces/i-monitor-step-result.js';

/** The assertion description `matchesSchema` writes (appendix A.4). */
const matchesSchemaDescription = 'matchesSchema';

/** The diagnostic a skipped check carries when an `{{env.NAME}}` it uses is unset. */
const environmentVariableMissingCode = 'Monitor/EnvironmentVariableMissing';

/** The name inside the `{{env.NAME}}` of that diagnostic's message. */
const environmentNamePattern = /\{\{env\.([^}]+)\}\}/u;

/** The failure kinds a step reports before or instead of its assertions, and the class each maps to. */
const classByFailureKind: Readonly<Record<MonitorFailureKind, FailureClass>> = {
  [MonitorFailureKind.assertion]: FailureClass.assertion,
  [MonitorFailureKind.timeout]: FailureClass.timeout,
  [MonitorFailureKind.checkTimeout]: FailureClass.timeout,
  [MonitorFailureKind.network]: FailureClass.network,
  [MonitorFailureKind.unresolvedVariable]: FailureClass.unresolvedVariable,
  [MonitorFailureKind.script]: FailureClass.script,
  [MonitorFailureKind.configuration]: FailureClass.configuration,
};

/**
 * Explains the failed checks of a run report by fixed rules, with no model (F48, design §12): what failed, the
 * evidence, the likely class and the next command.
 */
export class MonitorExplainService {
  /**
   * Explains each failed or skipped check of a report.
   *
   * @remarks
   * A failed check is classed from its first failed step: a step failure by its kind, otherwise its first failed
   * assertion (`matchesSchema` is `schemaDrift`, a `status` source is `status`, any other is `assertion`). A skipped
   * check is `configuration`; one skipped for an unset `{{env.NAME}}` is told to set that variable, by name only.
   * A report whose checks all passed explains nothing.
   *
   * @param report - a `--format json` run report.
   * @returns one explanation per check that did not pass, in the report's order.
   */
  explain(report: IMonitorRunReport): IMonitorExplanation {
    return {
      checks: report.checks
        .filter(({ status }) => status !== MonitorCheckStatus.passed)
        .map((check) =>
          check.status === MonitorCheckStatus.skipped
            ? this.explainSkipped(check, report.diagnostics)
            : this.explainFailed(check),
        ),
    };
  }

  /** Explains a check that did not run: its pre-flight diagnostics say why. */
  private explainSkipped(
    check: IMonitorCheckResult,
    diagnostics: readonly IDiagnostic[],
  ): ICheckExplanation {
    const own = diagnostics.filter(({ location }) => location.config?.file === check.file);
    const missing = own.find(({ code }) => code === environmentVariableMissingCode);
    const name =
      missing === undefined ? undefined : environmentNamePattern.exec(missing.message)?.[1];
    const evidence = own.map(({ code, message }) => `${code}: ${message}`);
    if (name === undefined) {
      return {
        check: check.name,
        failureClass: FailureClass.configuration,
        summary: 'the check was skipped',
        evidence,
        nextCommand: 'stainlex lint',
      };
    }
    return {
      check: check.name,
      failureClass: FailureClass.configuration,
      summary: `the check was skipped: environment variable ${name} is not set`,
      evidence,
      nextCommand: `${name}=<value> stainlex monitor run ${check.name} --format json`,
    };
  }

  /** Explains a check that failed, from the first step that failed. */
  private explainFailed(check: IMonitorCheckResult): ICheckExplanation {
    const step = check.steps.find(({ status }) => status === MonitorStepStatus.failed);
    if (step === undefined) {
      return {
        check: check.name,
        failureClass: FailureClass.assertion,
        summary: 'the check failed, and its report holds no failed step',
        evidence: [],
        nextCommand: this.rerun(check),
      };
    }
    const assertion = step.assertions.find(({ status }) => status === MonitorStepStatus.failed);
    const failureClass = this.classify(step, assertion);
    return {
      check: check.name,
      failureClass,
      summary: `step ${step.index} "${step.label}" failed: ${this.describeFailure(step, assertion)}`,
      evidence: this.collectEvidence(step, assertion),
      nextCommand:
        failureClass === FailureClass.configuration ? 'stainlex lint' : this.rerun(check),
    };
  }

  /** The class of a failed step: its failure kind, else its first failed assertion. */
  private classify(
    step: IMonitorStepResult,
    assertion: IMonitorAssertionResult | undefined,
  ): FailureClass {
    if (step.failure !== null && step.failure.kind !== MonitorFailureKind.assertion) {
      return classByFailureKind[step.failure.kind];
    }
    if (assertion?.description === matchesSchemaDescription) {
      return FailureClass.schemaDrift;
    }
    return assertion?.description.startsWith(`${AssertionSource.status} `) === true
      ? FailureClass.status
      : FailureClass.assertion;
  }

  /** The one line saying what failed: the step's failure reason, else the assertion's expected and actual. */
  private describeFailure(
    step: IMonitorStepResult,
    assertion: IMonitorAssertionResult | undefined,
  ): string {
    if (step.failure !== null && step.failure.kind !== MonitorFailureKind.assertion) {
      return step.failure.reason;
    }
    return assertion === undefined
      ? 'an assertion did not hold'
      : `${assertion.description}: expected ${assertion.expected}, got ${assertion.actual}`;
  }

  /** The report lines that show the failure: the failure, the failed assertions and the response status. */
  private collectEvidence(
    step: IMonitorStepResult,
    assertion: IMonitorAssertionResult | undefined,
  ): string[] {
    const evidence: string[] = [];
    if (step.failure !== null) {
      evidence.push(`${step.failure.kind}: ${step.failure.reason}`);
    }
    for (const failed of step.assertions.filter(
      ({ status }) => status === MonitorStepStatus.failed,
    )) {
      evidence.push(`${failed.description}: expected ${failed.expected}, got ${failed.actual}`);
    }
    if (step.response !== null && assertion !== undefined) {
      evidence.push(`response status ${step.response.status}`);
    }
    return evidence;
  }

  /** The command that runs the failed check again with the report as JSON. */
  private rerun(check: IMonitorCheckResult): string {
    return `stainlex monitor run ${check.name} --format json`;
  }
}
