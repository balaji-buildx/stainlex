import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { ISdkModel } from '@stainlex/sdk-model';
import {
  type IConformanceDriver,
  type IOutputFile,
  type IToolCommand,
  singleConformanceRunVariants,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  goConformanceBuildVariants,
  goDriverBinaryName,
  goDriverModulePath,
  goModuleProxyPath,
  goSdkDirectoryName,
} from '../constants/go-conformance-driver.constant.js';
import { goTarget, runtimeModulePath } from '../constants/go-target.constant.js';
import type { IGoConformanceDriverParts } from '../interfaces/i-go-conformance-driver-parts.js';

/** `conformance/main.go`, the driver template, resolved the same way from `src/services/` and `dist/services/`. */
const defaultTemplatePath = fileURLToPath(new URL('../../conformance/main.go', import.meta.url));

/** The repository root, from `src/services/` or `dist/services/`: where the seeded module proxy is. */
const repositoryRoot = fileURLToPath(new URL('../../../../../', import.meta.url));

/** A line break as Windows, old Mac or POSIX tools write it. */
const lineBreakPattern = /\r\n?/g;

/**
 * The Go target's conformance driver (F20; M4 task 326, M5 task 461): a Go program generated from
 * the SDK model for each fixture and surface, `main.go` and `calls.go`, compiled once per fixture
 * build and run per scenario as a built binary (controller ruling ON-11, `ToolchainKind.builtBinary`).
 *
 * @remarks
 * - Each fixture is built twice, `v1` and `v2` (`goConformanceBuildVariants`); `main.go` is the same
 *   for both, and `calls.go` (`GoDriverFileService`) holds what differs.
 * - The driver module requires the SDK and replaces it with `../sdk-go` (its `sdkDirectoryName`).
 *   The compile is offline: `GOPROXY` is the seeded module proxy under the repository root, as a
 *   `file://` URL, with `GOSUMDB=off`, `GOFLAGS=-mod=mod` and `GOTOOLCHAIN=local` (task 402's `env`).
 * - It runs the `await`, `withResponse`, `concurrent` and `abortAfterMs` modes. `pages`,
 *   `iterateAll`, `consumeStream` and `downloadToFile` need a paginated, streaming or binary method,
 *   which the Go writer does not write yet (each refused as a shape), so they are a fault naming the
 *   mode. Any unknown input key, argument or option is a fault too, never silently ignored.
 */
export class GoConformanceDriver implements IConformanceDriver {
  readonly target = goTarget;

  /** {@inheritDoc IConformanceDriver.sdkDirectoryName} */
  readonly sdkDirectoryName = goSdkDirectoryName;

  /** {@inheritDoc IConformanceDriver.runVariants} */
  readonly runVariants = singleConformanceRunVariants;

  /** {@inheritDoc IConformanceDriver.buildVariants} */
  readonly buildVariants = goConformanceBuildVariants;

  /**
   * @param parts - the module path, source and driver-file services.
   */
  constructor(private readonly parts: IGoConformanceDriverParts) {}

  /**
   * {@inheritDoc IConformanceDriver.prepareCommands}
   *
   * @remarks
   * One command, `go -C conformance build -o ../build/driver[.exe] .`, run in the fixture root
   * against the seeded module proxy.
   */
  prepareCommands(): readonly IToolCommand[] {
    return [
      {
        command: 'go',
        toolchain: ToolchainKind.go,
        args: ['-C', 'conformance', 'build', '-o', `../build/${goDriverBinaryName}`, '.'],
        env: [
          { name: 'GOPROXY', value: pathToFileURL(join(repositoryRoot, goModuleProxyPath)).href },
          { name: 'GOSUMDB', value: 'off' },
          { name: 'GOFLAGS', value: '-mod=mod' },
          { name: 'GOTOOLCHAIN', value: 'local' },
        ],
      },
    ];
  }

  /** {@inheritDoc IConformanceDriver.files} */
  files(model: ISdkModel): readonly IOutputFile[] {
    const { modulePath, goVersion } = this.parts.modulePathService.requireModuleIdentity(
      model.goTarget,
    );
    return [
      { path: 'conformance/go.mod', content: this.buildGoMod(modulePath, goVersion) },
      { path: 'conformance/main.go', content: this.buildMain(modulePath) },
      {
        path: 'conformance/calls.go',
        content: this.parts.goDriverFileService.buildCallsFile(model, modulePath),
      },
    ];
  }

  /** {@inheritDoc IConformanceDriver.runCommand} */
  runCommand(directory: string): IToolCommand {
    return {
      command: join(directory, 'build', goDriverBinaryName),
      toolchain: ToolchainKind.builtBinary,
      args: [],
    };
  }

  /** The driver module's `go.mod`: the SDK, replaced by the fixture's own. */
  private buildGoMod(modulePath: string, goVersion: string): string {
    return [
      `module ${goDriverModulePath}`,
      '',
      `go ${goVersion}`,
      '',
      `require ${modulePath} v0.0.0`,
      '',
      `replace ${modulePath} => ../${this.sdkDirectoryName}`,
      '',
    ].join('\n');
  }

  /** The template, importing the SDK by its module path. */
  private buildMain(modulePath: string): string {
    const template = readFileSync(defaultTemplatePath, 'utf8').replace(lineBreakPattern, '\n');
    return this.parts.goSourceService.sortImportGroups(
      template.replaceAll(runtimeModulePath, modulePath),
    );
  }
}
