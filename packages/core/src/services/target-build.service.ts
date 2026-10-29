import { type AddressInfo, createServer } from 'node:net';
import { posix } from 'node:path';

import type { DiagnosticCollector } from '@stainlex/diagnostics';
import { mockServerHost, testBaseUrlVariable } from '@stainlex/sdk-model';
import { type IOutputFile, TargetCheckStep } from '@stainlex/writer-kit';

import { MissingOutputPathException } from '../exceptions/missing-output-path.exception.js';
import type { ISelectedTarget } from '../interfaces/i-selected-target.js';
import type { ITargetBuildInputs } from '../interfaces/i-target-build-inputs.js';
import type { ITargetBuildParts } from '../interfaces/i-target-build-parts.js';
import type { IWrittenTarget } from '../interfaces/i-written-target.js';

/**
 * The write-targets stage of a build: for each target to build, write its files and artefacts,
 * swap them into its output path, then run its lint and test steps (phase 1 plan, M0 task 11).
 *
 * @remarks
 * - A target is built only when it is enabled (listed under `targets`), not `skip: true`, and shipped
 *   (has a registered writer). Its output path is checked for every target before any is written,
 *   so a missing one stops the build with nothing written.
 * - Targets are built in registry order, never config key order, so the run is the same every time
 *   (P3).
 * - The writer formats its own files (Prettier, in-process). The artefacts are written as their
 *   services produce them, because their bytes are pinned by their own specs.
 * - The test step runs against a mock server started on the SDK's bundled spec, on a free port, so a
 *   developer's own mock on the default port cannot fail the build. The mock is stopped in a
 *   `finally`, so a failing or throwing test step never leaves a Prism process behind.
 * - The test step is skipped when the lint step fails: a test run over code that does not compile
 *   only repeats the same finding.
 */
export class TargetBuildService {
  /**
   * @param parts - the writers, the artefacts, the output writer, the check runner and the mock.
   */
  constructor(private readonly parts: ITargetBuildParts) {}

  /**
   * Builds every selected target.
   *
   * @param inputs - the SDK model, the config, the spec and where each target goes.
   * @param collector - receives a `LinterCommandError` or `TestCommandError` for a failed step.
   * @returns each target written, with whether its checks passed.
   * @throws MissingOutputPathException when a selected target has no output path; nothing is
   *   written.
   * @throws OutputWriteFailedException when a target's files cannot be swapped into place.
   * @throws MockServerStartException when the mock server for the test step does not start.
   */
  async buildTargets(
    inputs: ITargetBuildInputs,
    collector: DiagnosticCollector,
  ): Promise<readonly IWrittenTarget[]> {
    const writtenTargets: IWrittenTarget[] = [];
    // Sequential on purpose: each target's checks spawn a toolchain, and the mock's free port is
    // only free until the next target asks for one.
    for (const selectedTarget of this.selectTargets(inputs)) {
      writtenTargets.push(await this.buildTarget(selectedTarget, inputs, collector));
    }
    return writtenTargets;
  }

  /**
   * Picks the targets to build, in registry order, and resolves each one's output path.
   */
  private selectTargets(inputs: ITargetBuildInputs): readonly ISelectedTarget[] {
    return this.parts.writers
      .filter((writer) => inputs.enabledTargets.includes(writer.target))
      .map((writer) => {
        const targetOutputPath = inputs.targetOutputPaths.find(
          (candidate) => candidate.target === writer.target,
        );
        if (targetOutputPath === undefined) {
          throw new MissingOutputPathException(writer.target);
        }
        return { writer, outputPath: targetOutputPath.outputPath };
      });
  }

  /**
   * Writes one target and runs its checks.
   */
  private async buildTarget(
    selectedTarget: ISelectedTarget,
    inputs: ITargetBuildInputs,
    collector: DiagnosticCollector,
  ): Promise<IWrittenTarget> {
    const { writer, outputPath } = selectedTarget;
    const sourceFiles = await writer.write(inputs.model, {
      generatorVersion: this.parts.generatorVersion,
    });
    const mockSpecFile = this.parts.artefactsModule.mockSpecFileService.build(inputs.spec);
    const files = [
      ...sourceFiles,
      ...this.buildArtefactFiles(selectedTarget, inputs),
      mockSpecFile,
    ];
    await this.parts.outputFileWriterService.writeAtomically(outputPath, files);
    const checksPassed = await this.runChecks(
      writer.target,
      outputPath,
      posix.join(outputPath, mockSpecFile.path),
      collector,
    );
    return { target: writer.target, outputPath, fileCount: files.length, checksPassed };
  }

  /**
   * Builds the files beside the target's source: package files, README and `.stats.yml`.
   *
   * @remarks
   * M0 has artefacts for TypeScript only (F34), so any other target gets none. The artefacts read
   * `targets.typescript.package_name`; config validation already requires it of an enabled
   * TypeScript target (D21), and the artefacts still guard it with `MissingPackageNameException`.
   */
  private buildArtefactFiles(
    selectedTarget: ISelectedTarget,
    inputs: ITargetBuildInputs,
  ): readonly IOutputFile[] {
    if (selectedTarget.writer.target !== this.parts.typeScriptWriter.target) {
      return [];
    }
    const { readmeFileService, statsFileService, typeScriptPackageFilesService } =
      this.parts.artefactsModule;
    return [
      ...typeScriptPackageFilesService.build(inputs.model, inputs.config),
      readmeFileService.build(inputs.model, inputs.config),
      statsFileService.build(inputs.model),
    ];
  }

  /**
   * Runs the lint step, then the test step against a mock server.
   *
   * @returns `true` when both passed.
   */
  private async runChecks(
    target: string,
    outputPath: string,
    mockSpecPath: string,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { checkCommandRunnerService, mockServer } = this.parts;
    const lintPassed = await checkCommandRunnerService.run(
      { target, step: TargetCheckStep.lint, outputPath, environment: {} },
      collector,
    );
    if (!lintPassed) {
      return false;
    }
    const mockServerHandle = await mockServer.start(mockSpecPath, await this.findFreePort());
    try {
      return await checkCommandRunnerService.run(
        {
          target,
          step: TargetCheckStep.test,
          outputPath,
          environment: { [testBaseUrlVariable]: mockServerHandle.baseUrl },
        },
        collector,
      );
    } finally {
      await mockServerHandle.stop();
    }
  }

  /**
   * Asks the operating system for a free port on the mock server's host.
   *
   * @returns the port, already released for the mock server to bind.
   */
  private async findFreePort(): Promise<number> {
    const probe = createServer();
    await new Promise<void>((resolve, reject) => {
      probe.once('error', reject);
      probe.listen(0, mockServerHost, resolve);
    });
    // Node types `address()` for every kind of server; after `listen` on a TCP port it is always an
    // `AddressInfo` (a string means a pipe, `null` an unbound server).
    const { port } = probe.address() as AddressInfo;
    await new Promise<void>((resolve) => probe.close(() => resolve()));
    return port;
  }
}
