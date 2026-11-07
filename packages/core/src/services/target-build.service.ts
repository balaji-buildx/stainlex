import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { type AddressInfo, createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ICheckConfigContext } from '@stainlex/artefacts';
import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  DomainException,
  type IDiagnostic,
} from '@stainlex/diagnostics';
import { type ISdkModel, mockServerHost, testBaseUrlVariable } from '@stainlex/sdk-model';
import {
  type IOutputFile,
  type ITargetWarning,
  type ITargetWriter,
  type IUnwritableShape,
  TargetCheckStep,
} from '@stainlex/writer-kit';

import { MissingOutputPathException } from '../exceptions/missing-output-path.exception.js';
import type { IBuildSources } from '../interfaces/i-build-sources.js';
import type { ISelectedTarget } from '../interfaces/i-selected-target.js';
import type { ITargetBuildInputs } from '../interfaces/i-target-build-inputs.js';
import type { ITargetCheckRun } from '../interfaces/i-target-check-run.js';
import type { ITargetBuildParts } from '../interfaces/i-target-build-parts.js';
import type { ITargetsOutcome } from '../interfaces/i-targets-outcome.js';
import type { IWrittenTarget } from '../interfaces/i-written-target.js';

/** The name prefix of the directory, in the operating system's temp directory, a check runs from. */
const checkDirectoryPrefix = 'stainlex-check-';

/**
 * The write-targets stage of a build: for each target to build, write its files and artefacts into
 * a temporary sibling of its output path, run its lint and test steps there, and replace the output
 * path only when they pass (phase 1 plan, M0 task 11; architecture v2, "a partial write when a target
 * fails").
 *
 * @remarks
 * - A target is built only when it is enabled (listed under `targets`), not `skip: true`, and shipped
 *   (has a registered writer). Its output path is checked for every target before any is written,
 *   so a missing one stops the build with nothing written.
 * - A target whose lint or test step fails is not written: its prepared files are discarded and its
 *   output path keeps the previous output. Only the prepared files are committed, never what a check
 *   left behind.
 * - Targets are built in registry order, never config key order, so the run is the same every time
 *   (P3).
 * - The writer formats its own files (Prettier, in-process). The artefacts are written as their
 *   services produce them, because their bytes are pinned by their own specs.
 * - The test step runs against a mock server started on the SDK's bundled spec, on a free port, so a
 *   developer's own mock on the default port cannot fail the build. The mock is stopped in a
 *   `finally`, so a failing or throwing test step never leaves a Prism process behind.
 * - The test step is skipped when the lint step fails: a test run over code that does not compile
 *   only repeats the same finding. Under `--skip-tests` it is skipped when lint passes too, with a
 *   `Build/TestsSkipped` Note per target built; the lint step still runs and still fails the build.
 * - The checks run from a new directory outside the SDK's tree that holds the target's check-only
 *   configs, which give the toolchain to the checks by absolute path from stainlex's installation
 *   (ruling G42). A build therefore works wherever the SDK is written, with no `node_modules` above
 *   it, and nothing is ever linked into the SDK's tree.
 * - A deliberate failure (`DomainException`) ends the stage and is returned with the targets built
 *   before it, so the caller can report both; anything else is an internal fault and propagates.
 * - Before any of this, at the SDK-model stage of `lint` and `build` alike, each enabled, shipped
 *   target's writer lists the shapes it cannot write yet, each reported as
 *   `Unsupported/NotYetWritten`; such a target is not written and lands in `failedTargets`
 *   (design §3C, G22, G47-I5).
 */
export class TargetBuildService {
  /**
   * @param parts - the writers, the artefacts, the output writer, the check runner and the mock.
   */
  constructor(private readonly parts: ITargetBuildParts) {}

  /**
   * Asks each enabled, shipped target's writer to inspect the SDK model once, and reports each shape
   * it cannot write yet, so `lint` and `build` agree (design §3C). A target with no shape also has
   * its Warnings reported, at Warning severity (D4); a blocked target's are not, as it is not written.
   *
   * @param model - the SDK model.
   * @param sources - the enabled targets, and the spec and config that locate each finding.
   * @param collector - receives one `Unsupported/NotYetWritten` Error per shape, naming the target,
   *   located at the shape's spec node, else at the config key that makes it, else, for a shape no
   *   one key makes (a file path collision), at `targets.<target>` (UNCONFIRMED, D38; ruling M71).
   * @returns the targets with any such shape, in registry order: they are not written.
   */
  reportUnwritableShapes(
    model: ISdkModel,
    sources: IBuildSources,
    collector: DiagnosticCollector,
  ): readonly string[] {
    return this.parts.writers
      .filter((writer) => sources.enabledTargets.includes(writer.target))
      .filter((writer) => {
        const { shapes, warnings } = writer.inspect(model);
        for (const shape of shapes) {
          collector.add(this.toUnwritableShapeDiagnostic(writer, shape, sources));
        }
        if (shapes.length === 0) {
          for (const warning of warnings) {
            collector.add(this.toTargetWarningDiagnostic(writer, warning, sources));
          }
        }
        return shapes.length > 0;
      })
      .map(({ target }) => target);
  }

  /**
   * Describes one Warning a writer raises at Warning severity, located at its spec node, else at
   * `targets.<target>`.
   */
  private toTargetWarningDiagnostic(
    writer: ITargetWriter,
    warning: ITargetWarning,
    sources: IBuildSources,
  ): IDiagnostic {
    const { spec, configDocument } = sources.modelSource;
    const { target } = writer;
    return {
      code: warning.code,
      severity: DiagnosticSeverity.warning,
      message: `The ${target} target: ${warning.description}.`,
      location:
        warning.specPointer === null
          ? { spec: null, config: configDocument.positions.positionOf(`targets.${target}`) }
          : this.parts.specPointerService.locateNode(spec.positions, warning.specPointer),
      target,
      fix: null,
    };
  }

  /** Describes one unwritable shape as its `Unsupported/NotYetWritten` finding. */
  private toUnwritableShapeDiagnostic(
    writer: ITargetWriter,
    shape: IUnwritableShape,
    sources: IBuildSources,
  ): IDiagnostic {
    const { spec, configDocument } = sources.modelSource;
    const { target } = writer;
    const { positions } = configDocument;
    const configLocation =
      (shape.configKeyPath === null ? null : positions.positionOf(shape.configKeyPath)) ??
      positions.positionOf(`targets.${target}`);
    return {
      code: 'Unsupported/NotYetWritten',
      severity: DiagnosticSeverity.error,
      message: `The ${target} target cannot write ${shape.description} yet (${shape.owner}), so ${target} is not built.`,
      location:
        shape.specPointer === null
          ? { spec: null, config: configLocation }
          : this.parts.specPointerService.locateNode(spec.positions, shape.specPointer),
      target,
      fix: null,
    };
  }

  /**
   * Builds every selected target.
   *
   * @param inputs - the SDK model, the config, the spec and where each target goes.
   * @param collector - receives a `LinterCommandError` or `TestCommandError` for a failed step.
   * @returns the targets written, the targets whose checks failed or that have an unwritable shape
   *   (`blockedTargets`), and the deliberate failure that stopped the stage, if any: a
   *   `MissingOutputPathException` (nothing written), an `OutputWriteFailedException`, a
   *   `MockServerStartException` or a `CheckCommandUnavailableException` (a missing toolchain).
   */
  async buildTargets(
    inputs: ITargetBuildInputs,
    collector: DiagnosticCollector,
  ): Promise<ITargetsOutcome> {
    const writtenTargets: IWrittenTarget[] = [];
    const failedTargets: string[] = [];
    try {
      // Sequential on purpose: each target's checks spawn a toolchain, and the mock's free port is
      // only free until the next target asks for one.
      for (const selectedTarget of this.selectTargets(inputs)) {
        const isBlocked = inputs.blockedTargets.includes(selectedTarget.writer.target);
        const writtenTarget = isBlocked
          ? null
          : await this.buildTarget(selectedTarget, inputs, collector);
        if (writtenTarget === null) {
          failedTargets.push(selectedTarget.writer.target);
        } else {
          writtenTargets.push(writtenTarget);
        }
      }
    } catch (error) {
      if (!(error instanceof DomainException)) {
        throw error;
      }
      return { writtenTargets, failedTargets, error };
    }
    return { writtenTargets, failedTargets, error: null };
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
   * Prepares one target, checks it, and commits it only when its checks pass.
   *
   * @returns the written target, or `null` when its checks failed and nothing was written.
   */
  private async buildTarget(
    selectedTarget: ISelectedTarget,
    inputs: ITargetBuildInputs,
    collector: DiagnosticCollector,
  ): Promise<IWrittenTarget | null> {
    const { writer, outputPath } = selectedTarget;
    const { outputFileWriterService } = this.parts;
    const sourceFiles = await writer.write(inputs.model, {
      generatorVersion: this.parts.generatorVersion,
    });
    const mockSpecFile = this.parts.artefactsModule.mockSpecFileService.build(inputs.spec);
    const prepared = await outputFileWriterService.prepare(outputPath, [
      ...sourceFiles,
      ...this.buildArtefactFiles(
        selectedTarget,
        inputs,
        sourceFiles.map(({ path }) => path),
      ),
      mockSpecFile,
    ]);
    const checksPassed = await this.runInCheckDirectory(
      selectedTarget,
      inputs.model,
      prepared.temporaryPath,
      (workingDirectory) =>
        this.runChecks(
          {
            target: writer.target,
            workingDirectory,
            mockSpecPath: join(prepared.temporaryPath, mockSpecFile.path),
            isTestStepSkipped: inputs.isTestStepSkipped,
          },
          collector,
        ),
    ).catch(async (error: unknown) => {
      // The check's own failure is what the user must see. A temporary directory that cannot be
      // deleted on top of it has a fresh random name, so no later run trips over it.
      await outputFileWriterService.discard(prepared).catch(() => undefined);
      throw error;
    });
    if (!checksPassed) {
      await outputFileWriterService.discard(prepared);
      return null;
    }
    await outputFileWriterService.commit(prepared);
    if (inputs.isTestStepSkipped) {
      this.raiseTestsSkippedNote(writer.target, collector);
    }
    return { target: writer.target, outputPath, fileCount: prepared.files.length };
  }

  /**
   * Raises the `Build/TestsSkipped` Note for a target whose output is committed.
   *
   * @remarks
   * Raised only after the commit, so a target that fails to commit leaves no Note: F04 and F42
   * promise one per target built.
   *
   * @param target - the target built without running its tests.
   * @param collector - receives the Note.
   */
  private raiseTestsSkippedNote(target: string, collector: DiagnosticCollector): void {
    collector.add({
      code: 'Build/TestsSkipped',
      severity: DiagnosticSeverity.note,
      message: `The SDK's tests were not run for the ${target} target because of --skip-tests.`,
      location: { spec: null, config: null },
      target,
      fix: null,
    });
  }

  /**
   * Builds the files beside the target's source: package files, README, `.stats.yml`, and the
   * organisation files (`CONTRIBUTING.md`, `SECURITY.md`, `CODEOWNERS`) and, when `node_migration`
   * is set, `MIGRATION.md`.
   *
   * @remarks
   * M0 has artefacts for TypeScript only (F34), so any other target gets none. The artefacts read
   * the SDK model alone: its package name, from `targets.typescript.package_name`, which config
   * validation requires of an enabled TypeScript target (D21) and the artefacts still guard with
   * `MissingPackageNameException`. `package.json`'s `exports` map is derived from `sourcePaths`,
   * the paths the target writer wrote.
   */
  private buildArtefactFiles(
    selectedTarget: ISelectedTarget,
    inputs: ITargetBuildInputs,
    sourcePaths: readonly string[],
  ): readonly IOutputFile[] {
    if (selectedTarget.writer.target !== this.parts.typeScriptWriter.target) {
      return [];
    }
    const {
      apiMdFileService,
      organisationFilesService,
      licenseFileService,
      migrationFileService,
      readmeFileService,
      statsFileService,
      typeScriptPackageFilesService,
    } = this.parts.artefactsModule;
    const migrationFile = migrationFileService.build(inputs.model, inputs.config);
    return [
      ...organisationFilesService.build(inputs.model, inputs.config),
      licenseFileService.build(inputs.model),
      ...(migrationFile === null ? [] : [migrationFile]),
      ...typeScriptPackageFilesService.build(inputs.model, sourcePaths),
      readmeFileService.build(inputs.model),
      apiMdFileService.build(inputs.model),
      statsFileService.build(inputs.model),
    ];
  }

  /**
   * Writes the target's check-only configs into a new directory outside the SDK's tree, runs the
   * checks with it, and deletes it afterwards, whatever happened.
   *
   * @param selectedTarget - the target being checked.
   * @param model - the SDK model, which the configs read (the package name).
   * @param sdkPath - the prepared SDK directory.
   * @param check - runs the checks from the directory it is given.
   * @returns what `check` returned.
   * @remarks
   * - The checks run from the config directory, where `tsc -p tsconfig.json` and `jest` find the
   *   check-only configs, which point them back at `sdkPath`. A target with no check-only configs
   *   is checked from `sdkPath` itself.
   * - The directory comes from `mkdtemp`, which creates it exclusively under a fresh name. Its name
   *   never reaches the output, so it does not go through `IRandom`.
   * - Deleting it is best effort: a leftover in the operating system's temp directory is clutter,
   *   and must not hide the check's own outcome.
   */
  private async runInCheckDirectory(
    selectedTarget: ISelectedTarget,
    model: ISdkModel,
    sdkPath: string,
    check: (workingDirectory: string) => Promise<boolean>,
  ): Promise<boolean> {
    const configDirectory = await mkdtemp(join(tmpdir(), checkDirectoryPrefix));
    try {
      const configFiles = this.buildCheckConfigFiles(selectedTarget, model, {
        sdkPath,
        configDirectory,
        resolvePackageDirectory: (packageName) =>
          this.parts.checkCommandRunnerService.resolveInstalledPath(
            selectedTarget.writer.target,
            packageName,
          ),
      });
      for (const file of configFiles) {
        await writeFile(join(configDirectory, file.path), file.content, 'utf8');
      }
      return await check(configFiles.length === 0 ? sdkPath : configDirectory);
    } finally {
      await rm(configDirectory, { recursive: true, force: true }).catch(() => undefined);
    }
  }

  /**
   * Builds the target's check-only configs.
   *
   * @remarks
   * M0 has them for TypeScript only, beside its other artefacts (F34), so any other target gets
   * none and is checked inside its own output.
   */
  private buildCheckConfigFiles(
    selectedTarget: ISelectedTarget,
    model: ISdkModel,
    context: ICheckConfigContext,
  ): readonly IOutputFile[] {
    if (selectedTarget.writer.target !== this.parts.typeScriptWriter.target) {
      return [];
    }
    return this.parts.artefactsModule.typeScriptPackageFilesService.buildCheckConfigFiles(
      model,
      context,
    );
  }

  /**
   * Runs the lint step, then the test step against a mock server, unless the tests are skipped.
   *
   * @param checkRun - the target, where its commands run, the mock server's spec and whether the
   *   test step is skipped.
   * @param collector - receives a failed step's diagnostic.
   * @returns `true` when every step that ran passed.
   * @remarks
   * Under `--skip-tests` the run ends after a passing lint step; `buildTarget` raises the
   * `Build/TestsSkipped` Note once the output is committed. No mock server is started, and a failed lint still
   * fails the build.
   */
  private async runChecks(
    checkRun: ITargetCheckRun,
    collector: DiagnosticCollector,
  ): Promise<boolean> {
    const { target, workingDirectory, mockSpecPath } = checkRun;
    const { checkCommandRunnerService, mockServer } = this.parts;
    const lintPassed = await checkCommandRunnerService.run(
      { target, step: TargetCheckStep.lint, workingDirectory, environment: {} },
      collector,
    );
    if (!lintPassed) {
      return false;
    }
    if (checkRun.isTestStepSkipped) {
      return true;
    }
    const mockServerHandle = await mockServer.start(mockSpecPath, await this.findFreePort());
    try {
      return await checkCommandRunnerService.run(
        {
          target,
          step: TargetCheckStep.test,
          workingDirectory,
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
