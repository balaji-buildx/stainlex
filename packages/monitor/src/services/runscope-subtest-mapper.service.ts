import type { IImportItem } from '../interfaces/i-import-item.js';
import type { IImportSite } from '../interfaces/i-import-site.js';
import type { IMappedValue } from '../interfaces/i-mapped-value.js';
import type { IMonitorStepConfig } from '../interfaces/i-monitor-step-config.js';
import type { IRunscopeAssertion } from '../interfaces/i-runscope-assertion.js';
import type { IRunscopeStep } from '../interfaces/i-runscope-step.js';
import type { IRunscopeSubtestTarget } from '../interfaces/i-runscope-subtest-target.js';
import type { IRunscopeVariable } from '../interfaces/i-runscope-variable.js';
import type { ImportItemBuilderService } from './import-item-builder.service.js';

/** A subtest variable read from the run's result: group 1 is the variable the used test set. */
const resultVariablePattern = /^variables\.(.+)$/;

/** What to do with a part of a subtest a `use` step cannot carry. */
const moveToUsedCheckAction = 'Add it to the used check, or to a step after the use, by hand.';

/**
 * Maps a Runscope subtest step to a `use` step (F48, 2026-12-12; the maintainer's ruling): the used test's steps run
 * inline, in the caller's environment and variables, and what they extract is visible after.
 *
 * @remarks
 * A subtest's result is a JSON document whose `result` is `pass` and whose `variables` are those the test set. So
 * `result equal pass` is what a `use` step does by failing when a used step fails, and a variable read from
 * `variables.<name>` is visible as `{{<name>}}`. Everything else a `use` step cannot carry is converted with changes
 * and named with an action; nothing makes the step manual but a missing `test_uuid` or `skipped`.
 */
export class RunscopeSubtestMapperService {
  /** @param itemBuilder - builds the items. */
  constructor(private readonly itemBuilder: ImportItemBuilderService) {}

  /**
   * Maps one subtest step.
   *
   * @param step - the Runscope step, `step_type: subtest`.
   * @param site - the step's site.
   * @param targets - each subtest's target by `test_uuid` (`IMappedBucket.subtestTargets`).
   * @returns `use: <check>` with the step's note, or `null` when the step names no test, with every finding.
   */
  mapSubtest(
    step: IRunscopeStep,
    site: IImportSite,
    targets: ReadonlyMap<string, IRunscopeSubtestTarget>,
  ): IMappedValue<IMonitorStepConfig> {
    const target = targets.get(step.test_uuid ?? '');
    if (target === undefined) {
      const reason = 'The subtest names no test (no test_uuid).';
      const action = 'Add a use step naming the check it should run, by hand.';
      const at = this.itemBuilder.child(site, 'test_uuid');
      return { value: null, items: [this.itemBuilder.manual(at, reason, action)] };
    }
    const items = [
      this.reportTarget(target, this.itemBuilder.child(site, 'test_uuid')),
      ...this.reportEnvironment(step, site),
      ...(step.assertions ?? []).map((assertion, index) =>
        this.reportAssertion(assertion, this.itemBuilder.child(site, 'assertions', index)),
      ),
      ...(step.variables ?? []).map((variable, index) =>
        this.reportVariable(variable, this.itemBuilder.child(site, 'variables', index)),
      ),
      ...this.reportCarriedNothing(step, site),
    ];
    const note = step.note === undefined || step.note === '' ? {} : { note: step.note };
    return { value: { use: target.checkName, ...note }, items };
  }

  private reportTarget(target: IRunscopeSubtestTarget, at: IImportSite): IImportItem {
    const reason = `The subtest becomes use: ${target.checkName}; the test's steps run inline in this check, not as a separate Runscope run.`;
    if (target.isImported) {
      return this.itemBuilder.withChanges(at, reason);
    }
    return this.itemBuilder.withChanges(
      at,
      `${reason} Runscope test ${target.uuid} (bucket ${target.bucketKey}) is not in this import, so ${target.checkName} is a stub.`,
      `Import Runscope test ${target.uuid} from bucket ${target.bucketKey}, then replace the stub ${target.checkName}.monitor.yml with its check, keeping the name, or point this use at the imported check.`,
    );
  }

  /** Another environment than the caller's: the used steps run in the caller's here. */
  private reportEnvironment(step: IRunscopeStep, site: IImportSite): IImportItem[] {
    const environment = step.environment_uuid ?? '';
    if (step.use_parent_environment !== false && environment === '') {
      return [];
    }
    return [
      this.itemBuilder.withChanges(
        this.itemBuilder.child(site, 'use_parent_environment'),
        `Runscope ran the subtest in its own environment ${environment === '' ? '(not named)' : environment}; a use step runs in this check's environment.`,
        'Set the variables the used check needs before the use step.',
      ),
    ];
  }

  private reportAssertion(assertion: IRunscopeAssertion, at: IImportSite): IImportItem {
    const isResultPass =
      assertion.source === 'response_json' &&
      assertion.property === 'result' &&
      assertion.comparison === 'equal' &&
      assertion.value === 'pass';
    if (isResultPass) {
      return this.itemBuilder.exact(
        at,
        'result equal pass is kept: a use step fails when any of its steps fails.',
      );
    }
    return this.itemBuilder.withChanges(
      at,
      `The subtest assertion ${assertion.source} ${assertion.comparison} is not carried by a use step.`,
      moveToUsedCheckAction,
    );
  }

  private reportVariable(variable: IRunscopeVariable, at: IImportSite): IImportItem {
    const setName = this.toResultVariableName(variable);
    if (setName === undefined || variable.name === null || variable.name === '') {
      return this.itemBuilder.withChanges(
        at,
        `The subtest variable from ${variable.source} ${variable.property ?? ''} is not carried by a use step.`,
        moveToUsedCheckAction,
      );
    }
    if (setName === variable.name) {
      return this.itemBuilder.exact(
        at,
        `The used check's {{${setName}}} is visible after the use.`,
      );
    }
    return this.itemBuilder.withChanges(
      at,
      `The used check sets {{${setName}}}, visible after the use by that name; the subtest read it as {{${variable.name}}}.`,
      `Read {{${setName}}} instead of {{${variable.name}}} in the steps after, or extract it as ${variable.name} in the used check.`,
    );
  }

  /** The variable the used test set that a subtest variable reads (`variables.<name>` of the result), if any. */
  private toResultVariableName(variable: IRunscopeVariable): string | undefined {
    return variable.source === 'response_json'
      ? resultVariablePattern.exec(variable.property ?? '')?.[1]
      : undefined;
  }

  /** `params`, scripts and `skipped`, which a `use` step does not carry. */
  private reportCarriedNothing(step: IRunscopeStep, site: IImportSite): IImportItem[] {
    const items: IImportItem[] = [];
    if ((step.params ?? []).length > 0) {
      items.push(
        this.itemBuilder.withChanges(
          this.itemBuilder.child(site, 'params'),
          'The subtest params are not passed: a use step takes none.',
          'Set them as variables before the use step.',
        ),
      );
    }
    if ((step.scripts ?? []).length > 0 || (step.before_scripts ?? []).length > 0) {
      items.push(
        this.itemBuilder.withChanges(
          this.itemBuilder.child(site, 'scripts'),
          'The subtest scripts are not run: a use step runs no script.',
          moveToUsedCheckAction,
        ),
      );
    }
    if (step.skipped === true) {
      items.push(
        this.itemBuilder.manual(
          this.itemBuilder.child(site, 'skipped'),
          'The meaning of skipped is UNCONFIRMED (shape:step.skipped); the use step is written and will run.',
          'Delete the step if Runscope did not run it.',
        ),
      );
    }
    return items;
  }
}
