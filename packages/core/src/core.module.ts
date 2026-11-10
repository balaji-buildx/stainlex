import { type FSWatcher, readFileSync, type Stats, statSync, watch } from 'node:fs';
import { availableParallelism } from 'node:os';

import { createArtefactsModule, ReadmeBlockUnitService } from '@stainlex/artefacts';
import {
  ConfigFixPatchService,
  createConfigModule,
  type IConfigModule,
  KeyPathService,
  stainlessConfigSchema,
} from '@stainlex/config';
import { createConformanceModule, defaultConformanceDirectories } from '@stainlex/conformance';
import { createDiagnosticsModule, type IDiagnosticsModule } from '@stainlex/diagnostics';
import { createMockServerModule } from '@stainlex/mock-server';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule, YamlEditService } from '@stainlex/source-positions';
import { createTypescriptModule } from '@stainlex/target-typescript';
import {
  createWriterKitModule,
  type ITargetWriter,
  type IWriterKitModule,
} from '@stainlex/writer-kit';

import { checkCommandTimeoutMs } from './constants/check-command-timeout.constant.js';
import { childProcessKillGraceMs } from './constants/child-process-kill-grace.constant.js';
import { watchDebounceMs } from './constants/watch-debounce.constant.js';
import type { IBuildRequest } from './interfaces/i-build-request.js';
import type { IBuildParts } from './interfaces/i-build-parts.js';
import type { IBuildSourceParts } from './interfaces/i-build-source-parts.js';
import type { IConformanceRunnerParts } from './interfaces/i-conformance-runner-parts.js';
import type { IConformanceWiring } from './interfaces/i-conformance-wiring.js';
import type { ICoreOptions } from './interfaces/i-core-options.js';
import type { ILintWithInputs } from './interfaces/i-lint-with-inputs.js';
import type { IPackageManifest } from './interfaces/i-package-manifest.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import type { ITargetBuildParts } from './interfaces/i-target-build-parts.js';
import type { ITargetCheckWiring } from './interfaces/i-target-check-wiring.js';
import { BuildInputService } from './services/build-input.service.js';
import { BuildOutcomeService } from './services/build-outcome.service.js';
import { BuildSourceService } from './services/build-source.service.js';
import { BuildService } from './services/build.service.js';
import { CheckCommandRunnerService } from './services/check-command-runner.service.js';
import { ChildProcessDriverRunner } from './services/child-process.driver-runner.js';
import { ChildProcessService } from './services/child-process.service.js';
import { ConformanceRunnerService } from './services/conformance-runner.service.js';
import { EnvService } from './services/env.service.js';
import { LintFixService } from './services/lint-fix.service.js';
import { LintWatchService } from './services/lint-watch.service.js';
import { NodeFileWatcher } from './services/node.file-watcher.js';
import { ReadmeBlockCheckService } from './services/readme-block-check.service.js';
import { TargetBuildService } from './services/target-build.service.js';
import { TargetCheckService } from './services/target-check.service.js';
import { ToolchainService } from './services/toolchain.service.js';
import { WorkspaceRelativePathService } from './services/workspace-relative-path.service.js';
import { WorkspaceService } from './services/workspace.service.js';

/**
 * The composition root: joins every package's module and binds each port to its adapter
 * (architecture v2).
 *
 * @param options - the clock and randomness the front end binds.
 * @returns the pipeline every front end calls.
 * @remarks
 * - Every child process (the check commands, Prism, and each conformance driver and its compile)
 *   goes through one `ChildProcessService`, which `IProcessLauncher` and `IProcessRunner` are bound to (G47-I6), and
 *   `IDriverRunner` through `ChildProcessDriverRunner` (no third spawn path). `stop` tree-kills the test command and the mock
 *   server together; the check's `finally` stop then finds the mock server already exited. `kill`
 *   reaches every tree at once, a Prism still starting too.
 * - `ITargetWriter` is bound to the registered writers, TypeScript only in M0; `IMockServer` to
 *   Prism; `IRemoteDocumentFetcher` to `NodeRemoteDocumentFetcher` with Node's default roots, which
 *   the spec loader calls only under `--allow-remote-refs` (D35); `IFileWatcher` to
 *   `NodeFileWatcher`, which only `lint --watch` starts; `IClock` and `IRandom` to
 *   `options`. Nothing in M0 reads the clock yet; it is bound here so the first stage that needs
 *   time takes it from the port rather than from `Date`.
 * - There is no dependency-injection framework. Each module is created once, so a stateless service
 *   is shared by every stage that needs it.
 */
export function createStainlexCore(options: ICoreOptions): IStainlexCore {
  const { yamlSourceService } = createSourcePositionsModule();
  const diagnosticsModule = createDiagnosticsModule();
  const configModule = createConfigModule(yamlSourceService);
  const openapiModule = createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null));
  const { sdkModelBuilderService, modelNamingService } = createSdkModelModule(
    openapiModule,
    configModule,
  );
  const typescriptModule = createTypescriptModule(modelNamingService);
  const writers = [typescriptModule.typeScriptWriter];
  const writerKitModule = createWriterKitModule(writers, options.random);
  const version = readGeneratorVersion();
  const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs);
  const checkCommandRunnerService = new CheckCommandRunnerService(
    writerKitModule.targetWriterRegistryService,
    childProcessService,
    new ToolchainService(new EnvService()),
    checkCommandTimeoutMs,
  );
  const targetBuildService = createTargetBuildService(
    writers,
    {
      generatorVersion: version,
      specPointerService: openapiModule.specPointerService,
    },
    writerKitModule,
    { checkCommandRunnerService, childProcessService },
  );
  const workspaceRelativePathService = new WorkspaceRelativePathService();
  const buildService = createBuildService(
    { configModule, openapiModule, generatorVersion: version },
    { diagnosticsModule, sdkModelBuilderService, targetBuildService },
    workspaceRelativePathService,
    writers,
  );
  return {
    version,
    configSchema: stainlessConfigSchema,
    ...createBuildMethods(buildService),
    ...createWorkspaceAndWatchMethods(
      buildService,
      configModule,
      diagnosticsModule,
      workspaceRelativePathService,
    ),
    ...createConformanceMethod({
      buildService,
      checkCommandRunnerService,
      childProcessService,
      yamlSourceService,
      toolchain: new ToolchainService(new EnvService()),
      drivers: [typescriptModule.typeScriptConformanceDriver],
      directories: options.conformanceDirectories ?? defaultConformanceDirectories,
    }),
    ...createProcessControls(childProcessService),
  };
}

/**
 * Wires the target builds: the writers, the artefacts, the output writer and the target checks.
 *
 * @param writers - the registered writers, in registry order. Each gets the artefacts built from
 *   its own language profile, so every target's README and `api.md` are written alike.
 * @param targetParts - the version and the spec pointer service.
 * @param writerKitModule - the output file writer.
 * @param checkWiring - the check runner and the child-process service: every check command, the
 *   README block check's compiler and the mock server run through the one child-process service,
 *   so `stop` can kill them.
 * @returns the target build service.
 */
function createTargetBuildService(
  writers: readonly ITargetWriter[],
  targetParts: Pick<ITargetBuildParts, 'generatorVersion' | 'specPointerService'>,
  writerKitModule: IWriterKitModule,
  checkWiring: ITargetCheckWiring,
): TargetBuildService {
  const { checkCommandRunnerService, childProcessService } = checkWiring;
  return new TargetBuildService({
    ...targetParts,
    writerArtefacts: writers.map((writer) => ({
      writer,
      artefactsModule: createArtefactsModule(
        writer.languageProfile,
        targetParts.specPointerService,
      ),
    })),
    outputFileWriterService: writerKitModule.outputFileWriterService,
    targetCheckService: new TargetCheckService({
      checkCommandRunnerService,
      readmeBlockCheckService: new ReadmeBlockCheckService(
        new ReadmeBlockUnitService(),
        childProcessService,
        checkCommandRunnerService,
        checkCommandTimeoutMs,
      ),
      mockServer: createMockServerModule(childProcessService).mockServer,
    }),
  });
}

/**
 * Binds `runConformance`: the conformance package's loader and scenario runner, with
 * `IDriverRunner` bound to `ChildProcessDriverRunner` over the one child-process service (no third
 * spawn path), so `stop` and `kill` reach every driver and every driver compile (unconfirmed name).
 *
 * @param wiring - the shared build, check-runner, child-process and YAML services, and the drivers.
 * @returns the pipeline method.
 * @remarks
 * Nothing here reads the scenario or fixture directories: the loader reads them when a run starts.
 * They are `wiring.directories`, the package's own unless the front end gave others (F20 acceptance 5).
 * The scenarios run at most `resolveConformanceConcurrency(availableParallelism())` at once.
 */
function createConformanceMethod(
  wiring: IConformanceWiring,
): Pick<IStainlexCore, 'runConformance'> {
  const { buildService, checkCommandRunnerService, childProcessService, directories } = wiring;
  const { scenarioLoaderService, scenarioRunService } = createConformanceModule(
    wiring.yamlSourceService,
    new ChildProcessDriverRunner(childProcessService),
  );
  const runnerParts: IConformanceRunnerParts = {
    buildWithModel: (request) => buildService.buildWithModel(request),
    loadScenarios: () =>
      scenarioLoaderService.loadAll(directories.scenariosDirectory, directories.fixturesDirectory),
    runScenario: (loaded, context) => scenarioRunService.run(loaded, context),
    runChildProcess: (request) => childProcessService.run(request),
    resolveInstalledPath: (target, specifier) =>
      checkCommandRunnerService.resolveInstalledPath(target, specifier),
    toolchain: wiring.toolchain,
    drivers: wiring.drivers,
    fixturesDirectory: directories.fixturesDirectory,
    builtFixturesDirectory: directories.builtFixturesDirectory,
    cpuCount: availableParallelism(),
    compileTimeoutMs: checkCommandTimeoutMs,
  };
  const conformanceRunnerService = new ConformanceRunnerService(runnerParts);
  return { runConformance: (request) => conformanceRunnerService.run(request) };
}

/**
 * Binds `build`, `lint` and `transformSpec` to the one build service.
 *
 * @param buildService - runs the pipeline for every command that reads a spec and a config.
 * @returns the three pipeline methods.
 */
function createBuildMethods(
  buildService: BuildService,
): Pick<IStainlexCore, 'build' | 'lint' | 'transformSpec'> {
  return {
    build: (request) => buildService.build(request),
    lint: (request) => buildService.lint(request),
    transformSpec: (request) => buildService.transformSpec(request),
  };
}

/**
 * Binds `stop` and `kill` to the one child-process service, which runs every check command and
 * launches every mock server.
 *
 * @param childProcessService - runs and launches every child process.
 * @returns `stop`, which ends the running check, and `kill`, which ends every process now.
 */
function createProcessControls(
  childProcessService: ChildProcessService,
): Pick<IStainlexCore, 'stop' | 'kill'> {
  return {
    stop: () => childProcessService.stopAll(),
    kill: (): void => {
      childProcessService.killAllNow();
    },
  };
}

/**
 * Wires the pipeline runner and the source stages it runs first.
 *
 * @param sourceParts - the config and openapi modules and the version.
 * @param buildParts - the collector factory, the SDK-model builder and the target builds.
 * @param workspaceRelativePathService - builds each run's path scope; shared with the workspace
 *   commands.
 * @param writers - the registered writers: their targets are the shipped ones, and each reserves
 *   type names in its own idiom.
 * @returns the build service.
 */
function createBuildService(
  sourceParts: Omit<
    IBuildSourceParts,
    | 'workspaceRelativePathService'
    | 'buildInputService'
    | 'shippedTargets'
    | 'reservedTypeNamesByTarget'
  >,
  buildParts: Pick<
    IBuildParts,
    'diagnosticsModule' | 'sdkModelBuilderService' | 'targetBuildService'
  >,
  workspaceRelativePathService: WorkspaceRelativePathService,
  writers: readonly ITargetWriter[],
): BuildService {
  const buildInputService = new BuildInputService();
  return new BuildService({
    ...buildParts,
    buildSourceService: new BuildSourceService({
      ...sourceParts,
      shippedTargets: writers.map((writer) => writer.target),
      reservedTypeNamesByTarget: new Map(
        writers.map((writer) => [writer.target, writer.reservedTypeNames]),
      ),
      workspaceRelativePathService,
      buildInputService,
    }),
    workspaceRelativePathService,
    buildOutcomeService: new BuildOutcomeService(
      buildParts.diagnosticsModule,
      workspaceRelativePathService,
    ),
    buildInputService,
  });
}

/**
 * Binds `workspace init`, `workspace status`, `lint --fix` and `lint --watch`, with `IFileWatcher` bound to
 * `NodeFileWatcher` over Node's `fs.watch` and `fs.statSync`.
 *
 * @param buildService - runs each `lint` the watch starts.
 * @param configModule - discovery and the workspace file writer.
 * @param diagnosticsModule - the collector factory discovery needs.
 * @param workspaceRelativePathService - makes the workspace's and the failures' paths relative.
 * @returns the five pipeline methods.
 */
function createWorkspaceAndWatchMethods(
  buildService: BuildService,
  configModule: IConfigModule,
  diagnosticsModule: IDiagnosticsModule,
  workspaceRelativePathService: WorkspaceRelativePathService,
): Pick<
  IStainlexCore,
  'initWorkspace' | 'describeWorkspace' | 'fixLint' | 'watchLint' | 'watchFixLint'
> {
  const workspaceService = new WorkspaceService(
    configModule,
    diagnosticsModule,
    workspaceRelativePathService,
  );
  const lintCollectingInputs = (request: IBuildRequest): Promise<ILintWithInputs> =>
    buildService.lintCollectingInputs(request);
  const configFixPatchService = new ConfigFixPatchService(
    new KeyPathService(),
    new YamlEditService(),
  );
  const createLintFixService = (): LintFixService =>
    new LintFixService({ lint: lintCollectingInputs, configFixPatchService });
  const createLintWatchService = (
    lint: (request: IBuildRequest) => Promise<ILintWithInputs>,
  ): LintWatchService =>
    new LintWatchService({
      lint,
      listCandidatePaths: (request: IBuildRequest): string[] =>
        configModule.workspaceDiscoveryService.listCandidatePaths(request),
      fileWatcher: new NodeFileWatcher({
        watch: (directory, listener): FSWatcher => watch(directory, listener),
        stat: (path): Stats | undefined => statSync(path, { throwIfNoEntry: false }),
      }),
      debounceMs: watchDebounceMs,
    });
  return {
    initWorkspace: (request) => workspaceService.initWorkspace(request),
    describeWorkspace: (request) => workspaceService.describeWorkspace(request),
    fixLint: async (request) => (await createLintFixService().lintAndFix(request)).outcome,
    watchLint: (request, onOutcome, onFault, signal) =>
      createLintWatchService(lintCollectingInputs).watch(request, onOutcome, onFault, signal),
    watchFixLint: (request, onOutcome, onFault, signal): Promise<void> => {
      const lintFixService = createLintFixService();
      return createLintWatchService((lintRequest) => lintFixService.lintAndFix(lintRequest)).watch(
        request,
        onOutcome,
        onFault,
        signal,
      );
    },
  };
}

/**
 * Reads the generator's version from `@stainlex/core`'s own `package.json`, its one declaration.
 *
 * @remarks
 * The path is relative to this file, which sits one level below the package root both as source
 * (`src/`) and as build output (`dist/`). The manifest is stainlex's own file, shipped beside this
 * code and never user input, so it is typed rather than validated.
 */
function readGeneratorVersion(): string {
  const manifestPath = new URL('../package.json', import.meta.url);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as IPackageManifest;
  return manifest.version;
}
