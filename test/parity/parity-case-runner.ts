import { expect, type TestContext } from 'vitest';

import { ParityCaseKind } from './enums/parity-case-kind.enum.js';
import type { IBuildRun } from './interfaces/i-build-run.js';
import type { ICliBuildReport } from './interfaces/i-cli-build-report.js';
import type { IRefuseCase } from './interfaces/i-refuse-case.js';
import type { ParityCase } from './parity-case.js';
import type { ParityWorkspace } from './parity-workspace.js';
import type { SurfaceRunner } from './surface-runner.js';
import type { WireRunner } from './wire-runner.js';

/** How much of a CLI's output a failure message quotes, from the end. */
const quotedOutputChars = 4_000;

/**
 * Returns a build's report, failing with the CLI's output when there is none.
 *
 * @param run - the build.
 * @returns its report.
 */
function requireReport(run: IBuildRun): ICliBuildReport {
  if (run.report === null) {
    throw new Error(`The CLI printed no JSON report:\n${run.output.slice(-quotedOutputChars)}`);
  }
  return run.report;
}

/**
 * Runs one case of any kind and fails when it does not hold.
 *
 * @remarks
 * Whether a failure is expected is the caller's business: this only says whether the case holds.
 */
export class ParityCaseRunner {
  /**
   * @param wireRunner - runs wire cases.
   * @param surfaceRunner - runs surface cases.
   * @param workspace - builds the refusal projects.
   * @param adaptedBuild - how the adapted build ended.
   */
  constructor(
    private readonly wireRunner: WireRunner,
    private readonly surfaceRunner: SurfaceRunner,
    private readonly workspace: ParityWorkspace,
    private readonly adaptedBuild: IBuildRun,
  ) {}

  /**
   * Runs one case.
   *
   * @param parityCase - the case.
   * @param annotate - records what a case counts on its test, for the verbose report.
   * @throws an assertion error or an error saying why the case does not hold.
   */
  async run(parityCase: ParityCase, annotate: TestContext['annotate']): Promise<void> {
    if ('plannedWork' in parityCase) {
      throw new Error(`Not built yet: ${parityCase.plannedWork}.`);
    }
    switch (parityCase.kind) {
      case ParityCaseKind.wire:
        await this.wireRunner.run(parityCase);
        return;
      case ParityCaseKind.refuse:
        await this.runRefusal(parityCase);
        return;
      case ParityCaseKind.surface:
        await this.surfaceRunner.run(parityCase, annotate);
        return;
      case ParityCaseKind.build:
        this.assertAdaptedBuildPassed();
    }
  }

  /**
   * Builds the case's variant and checks it was refused as named.
   */
  private async runRefusal(refuseCase: IRefuseCase): Promise<void> {
    const run = await this.workspace.buildRefusal(refuseCase);
    const report = requireReport(run);
    const { code, messageFragment } = refuseCase.expectedRefusal;
    const refusals = [
      ...(report.error === null ? [] : [report.error]),
      ...report.diagnostics.filter((diagnostic) => diagnostic.severity === 'error'),
    ].map((refusal) => ({ code: refusal.code, message: refusal.message }));
    const isRefusedAsNamed = refusals.some(
      (refusal) => refusal.code === code && refusal.message.includes(messageFragment),
    );
    expect(
      isRefusedAsNamed,
      `no ${code} containing "${messageFragment}" among ${JSON.stringify(refusals, null, 2)}`,
    ).toBe(true);
    expect(run.exitCode, 'a refused build exits 1').toBe(1);
  }

  /**
   * Checks that the adapted build exited 0 and wrote its target, which means its generated tests
   * passed against Prism.
   */
  private assertAdaptedBuildPassed(): void {
    const report = requireReport(this.adaptedBuild);
    const failures = report.diagnostics.filter((diagnostic) => diagnostic.severity === 'error');
    expect({ exitCode: this.adaptedBuild.exitCode, error: report.error, failures }).toEqual({
      exitCode: 0,
      error: null,
      failures: [],
    });
    expect(report.failedTargets).toEqual([]);
  }
}
