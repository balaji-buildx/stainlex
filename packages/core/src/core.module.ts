import { type FSWatcher, readFileSync, type Stats, statSync, watch } from 'node:fs';

import { createArtefactsModule } from '@stainlex/artefacts';
import { createConfigModule, type IConfigModule, stainlessConfigSchema } from '@stainlex/config';
import { createDiagnosticsModule, type IDiagnosticsModule } from '@stainlex/diagnostics';
import { createMockServerModule, type IMockServer } from '@stainlex/mock-server';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { createTypescriptModule, type TypeScriptNamingService } from '@stainlex/target-typescript';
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
import type { ICoreOptions } from './interfaces/i-core-options.js';
import type { ILintWithInputs } from './interfaces/i-lint-with-inputs.js';
import type { IPackageManifest } from './interfaces/i-package-manifest.js';
import type { IStainlexCore } from './interfaces/i-stainlex-core.js';
import type { ITargetBuildParts } from './interfaces/i-target-build-parts.js';
import { BuildInputService } from './services/build-input.service.js';
import { BuildOutcomeService } from './services/build-outcome.service.js';
import { BuildSourceService } from './services/build-source.service.js';
import { BuildService } from './services/build.service.js';
import { CheckCommandRunnerService } from './services/check-command-runner.service.js';
import { ChildProcessService } from './services/child-process.service.js';
import { EnvService } from './services/env.service.js';
import { LintWatchService } from './services/lint-watch.service.js';
import { NodeFileWatcher } from './services/node.file-watcher.js';
import { TargetBuildService } from './services/target-build.service.js';
import { WorkspaceRelativePathService } from './services/workspace-relative-path.service.js';
import { WorkspaceService } from './services/workspace.service.js';

/**
 * The composition root: joins every package's module and binds each port to its adapter
 * (architecture v2).
 *
 * @param options - the clock and randomness the front end binds.
 * @returns the pipeline every front end calls.
 * @remarks
 * - Every child process (check commands) goes through one `ChildProcessService`, so `stop` can
 *   kill whatever is running. The mock server is stopped by the check that started it, in a
 *   `finally`, once `stop` has ended that check's test command. `kill` reaches both at once: the
 *   check commands' trees and every Prism the mock-server adapter has running, starting ones too.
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
  const { typeScriptWriter, typeScriptNamingService } = createTypescriptModule(modelNamingService);
  const writers = [typeScriptWriter];
  const writerKitModule = createWriterKitModule(writers, options.random);
  const version = readGeneratorVersion();
  const childProcessService = new ChildProcessService(new EnvService(), childProcessKillGraceMs);
  const { mockServer } = createMockServerModule();
  const targetBuildService = createTargetBuildService(
    {
      writers,
      typeScriptWriter,
      mockServer,
      generatorVersion: version,
      specPointerService: openapiModule.specPointerService,
    },
    typeScriptNamingService,
    writerKitModule,
    childProcessService,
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
    build: (request) => buildService.build(request),
    lint: (request) => buildService.lint(request),
    transformSpec: (request) => buildService.transformSpec(request),
    ...createWorkspaceAndWatchMethods(
      buildService,
      configModule,
      diagnosticsModule,
      workspaceRelativePathService,
    ),
    ...createProcessControls(childProcessService, mockServer),
  };
}

/**
 * Wires the target builds: the writers, the artefacts, the output writer and the check runner, which
 * runs every check command through the one child-process service so `stop` can kill it.
 *
 * @param targetParts - the writers, the mock server, the version and the spec pointer service.
 * @param typeScriptNamingService - the writer's naming service, which the README cases names with.
 * @param writerKitModule - the output file writer and the target writer registry the checks resolve
 *   a target through.
 * @param childProcessService - runs each check command.
 * @returns the target build service.
 */
function createTargetBuildService(
  targetParts: Pick<
    ITargetBuildParts,
    'writers' | 'typeScriptWriter' | 'mockServer' | 'generatorVersion' | 'specPointerService'
  >,
  typeScriptNamingService: TypeScriptNamingService,
  writerKitModule: IWriterKitModule,
  childProcessService: ChildProcessService,
): TargetBuildService {
  return new TargetBuildService({
    ...targetParts,
    artefactsModule: createArtefactsModule(typeScriptNamingService, targetParts.specPointerService),
    outputFileWriterService: writerKitModule.outputFileWriterService,
    checkCommandRunnerService: new CheckCommandRunnerService(
      writerKitModule.targetWriterRegistryService,
      childProcessService,
      checkCommandTimeoutMs,
    ),
  });
}

/**
 * Binds `stop` and `kill` to the child processes and the mock server they end.
 *
 * @param childProcessService - runs every check command.
 * @param mockServer - the mock server a check starts.
 * @returns `stop`, which ends the running check, and `kill`, which ends every process now.
 */
function createProcessControls(
  childProcessService: ChildProcessService,
  mockServer: IMockServer,
): Pick<IStainlexCore, 'stop' | 'kill'> {
  return {
    stop: () => childProcessService.stopAll(),
    kill: (): void => {
      childProcessService.killAllNow();
      mockServer.killAll();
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
 * Binds `workspace init`, `workspace status` and `lint --watch`, with `IFileWatcher` bound to
 * `NodeFileWatcher` over Node's `fs.watch` and `fs.statSync`.
 *
 * @param buildService - runs each `lint` the watch starts.
 * @param configModule - discovery and the workspace file writer.
 * @param diagnosticsModule - the collector factory discovery needs.
 * @param workspaceRelativePathService - makes the workspace's and the failures' paths relative.
 * @returns the three pipeline methods.
 */
function createWorkspaceAndWatchMethods(
  buildService: BuildService,
  configModule: IConfigModule,
  diagnosticsModule: IDiagnosticsModule,
  workspaceRelativePathService: WorkspaceRelativePathService,
): Pick<IStainlexCore, 'initWorkspace' | 'describeWorkspace' | 'watchLint'> {
  const workspaceService = new WorkspaceService(
    configModule,
    diagnosticsModule,
    workspaceRelativePathService,
  );
  const lintWatchService = new LintWatchService({
    lint: (request: IBuildRequest): Promise<ILintWithInputs> =>
      buildService.lintCollectingInputs(request),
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
    watchLint: (request, onOutcome, onFault, signal) =>
      lintWatchService.watch(request, onOutcome, onFault, signal),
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
