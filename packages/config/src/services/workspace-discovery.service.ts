import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';

import { DiagnosticSeverity, PipelineStoppedException } from '@stainlex/diagnostics';
import {
  type IParsedYaml,
  type YamlSourceService,
  YamlSyntaxException,
} from '@stainlex/source-positions';
import type { Ajv, ValidateFunction } from 'ajv';

import { schemaErrorMessages } from '../constants/schema-error-messages.constant.js';
import { ConfigFileNotFoundException } from '../exceptions/config-file-not-found.exception.js';
import { OutputPathOverlapException } from '../exceptions/output-path-overlap.exception.js';
import { WorkspaceFileInvalidException } from '../exceptions/workspace-file-invalid.exception.js';
import type { IProtectedPath } from '../interfaces/i-protected-path.js';
import type { ITargetOutputPath } from '../interfaces/i-target-output-path.js';
import type { IWorkspace } from '../interfaces/i-workspace.js';
import type { IWorkspaceFile } from '../interfaces/i-workspace-file.js';
import { workspaceFileSchema } from '../schemas/workspace-file.schema.js';

/** The workspace file's two documented names, current first (S14). Both are relative to a directory. */
const workspaceFileNames = [join('.stainless', 'workspace.json'), 'stainless-workspace.json'];

/** The directory a `.stainless/workspace.json` sits in; the project root is its parent. */
const stainlessDirectoryName = '.stainless';

/** Config file names read identically (D5), and the suffix of the per-project form. */
const configFileNames = ['stainlex.yml', 'stainless.yml'];
const configFileSuffix = '.stainless.yml';

/** The spec names looked for in the current directory when nothing names a spec, in preference order. */
const fallbackSpecNames = ['openapi.yml', 'openapi.json'];

/** A directory holding this marks a repository root, which upward discovery never leaves (Review Focus 5). */
const repositoryMarker = '.git';

/**
 * Resolves the config file, the specs and the target output paths of one run.
 *
 * @remarks
 * Precedence (F2, first match wins): an explicit `--config` path, then the workspace file's
 * `stainless_config`, then a config file in the current directory. Every path is returned absolute
 * and POSIX.
 */
export class WorkspaceDiscoveryService {
  private readonly validateWorkspaceFile: ValidateFunction<IWorkspaceFile>;

  /**
   * @param yamlSourceService - parses the workspace file (JSON is YAML), BOM and all.
   * @param ajv - the shared Ajv instance.
   */
  constructor(
    private readonly yamlSourceService: YamlSourceService,
    ajv: Ajv,
  ) {
    this.validateWorkspaceFile = ajv.compile(workspaceFileSchema);
  }

  /**
   * Discovers the inputs of one run.
   *
   * @param startDirectory - where stainlex was run; the search for a workspace file starts here.
   * @param configOverride - the `--config` path, or `null`. Relative to `startDirectory`.
   * @param specOverrides - spec paths given on the command line, relative to `startDirectory`.
   *   They replace the workspace file's `openapi_spec` when not empty.
   * @returns the resolved workspace.
   * @throws PipelineStoppedException carrying a fatal `Migration/AmbiguousConfigFile` when the
   *   current directory holds more than one config file and nothing chose one (P6: never pick
   *   silently).
   * @throws ConfigFileNotFoundException when no config file can be found.
   * @throws WorkspaceFileInvalidException when the workspace file has the wrong shape or cannot be
   *   read.
   * @throws OutputPathOverlapException when an output path is, or contains, the workspace file's
   *   directory, the config file, a spec, the current directory, the home directory or a
   *   filesystem root.
   * @remarks
   * The search for a workspace file walks up from `startDirectory` and stops after the first
   * directory containing `.git`, so a parent project's workspace is never picked up.
   */
  discover(
    startDirectory: string,
    configOverride: string | null,
    specOverrides: readonly string[],
  ): IWorkspace {
    const start = resolve(startDirectory);
    const workspaceFilePath = this.findWorkspaceFile(start);
    const workspaceFile =
      workspaceFilePath === null ? null : this.readWorkspaceFile(workspaceFilePath);
    // Paths in a workspace file are relative to the file itself (S14).
    const workspaceDirectory = workspaceFilePath === null ? start : dirname(workspaceFilePath);
    const configFromWorkspace = workspaceFile?.stainless_config;
    const workspace: IWorkspace = {
      rootDirectory: this.toPosixPath(
        workspaceFilePath === null ? start : this.resolveProjectRoot(workspaceFilePath),
      ),
      specPaths: this.resolveSpecPaths(start, specOverrides, workspaceDirectory, workspaceFile),
      configPath: this.toPosixPath(
        configOverride === null
          ? this.resolveConfigPath(start, workspaceDirectory, configFromWorkspace)
          : resolve(start, configOverride),
      ),
      targetOutputPaths: this.resolveTargetOutputPaths(workspaceDirectory, workspaceFile),
    };
    // Widest first, so an output path overlapping several is named by the one that says most.
    this.assertOutputPathsApart(workspace, [
      { description: 'the home directory', path: homedir() },
      { description: 'the current directory', path: start },
      { description: "the workspace file's directory", path: workspaceDirectory },
      { description: 'the config file', path: workspace.configPath },
      ...workspace.specPaths.map((path) => ({ description: 'the spec', path })),
    ]);
    return workspace;
  }

  /**
   * Refuses an output path that is, or contains, a path a build must never replace (ruling G41).
   *
   * @param workspace - the resolved workspace, whose output paths are checked.
   * @param protectedPaths - the run's inputs and the directories no build may replace. A
   *   filesystem root is added per output path.
   * @throws OutputPathOverlapException naming the first protected path an output path overlaps.
   * @remarks
   * A build swaps a whole directory into the output path, so an output path of `.`, of the
   * project, or of a parent of the spec would delete them. Being *inside* one of these is normal
   * (`./sdks/typescript` sits inside the current directory) and is not refused. Paths are compared
   * as real paths, so a symbolic link or `..` cannot hide an overlap, and without case on Windows,
   * whose file system ignores it. The output's own contents are the output file writer's check.
   */
  private assertOutputPathsApart(
    workspace: IWorkspace,
    protectedPaths: readonly IProtectedPath[],
  ): void {
    for (const targetOutputPath of workspace.targetOutputPaths) {
      const overlapped = this.findOverlappedPath(targetOutputPath, protectedPaths);
      if (overlapped !== undefined) {
        throw new OutputPathOverlapException(
          targetOutputPath.target,
          targetOutputPath.outputPath,
          `which is or contains ${overlapped.description} ${this.toPosixPath(overlapped.path)}`,
        );
      }
    }
  }

  /**
   * Finds the first protected path an output path is, or contains.
   *
   * @param targetOutputPath - the target and its output path.
   * @param protectedPaths - the paths it must not be or contain; a filesystem root is added.
   * @returns the protected path it overlaps, or `undefined` when it overlaps none.
   * @throws OutputPathOverlapException when the operating system refuses to resolve a real path
   *   (no permission, a link loop): an output path that cannot be checked is not written to, and the
   *   paths are the user's input, so this is not a stainlex fault.
   */
  private findOverlappedPath(
    targetOutputPath: ITargetOutputPath,
    protectedPaths: readonly IProtectedPath[],
  ): IProtectedPath | undefined {
    try {
      const outputRealPath = this.resolveRealPath(targetOutputPath.outputPath);
      return [
        { description: 'a filesystem root', path: parse(outputRealPath).root },
        ...protectedPaths,
      ].find((candidate) =>
        this.isSameOrInside(this.resolveRealPath(candidate.path), outputRealPath),
      );
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) {
        throw error;
      }
      throw new OutputPathOverlapException(
        targetOutputPath.target,
        targetOutputPath.outputPath,
        `which cannot be checked against the run's inputs, because a real path cannot be resolved (${error.message})`,
      );
    }
  }

  /**
   * Resolves symbolic links in the part of a path that exists, because an output path usually
   * does not exist yet.
   *
   * @param path - an absolute path.
   * @returns the real path of its nearest existing ancestor, with the rest appended, lower-cased on
   *   Windows.
   */
  private resolveRealPath(path: string): string {
    const absolutePath = resolve(path);
    const parent = dirname(absolutePath);
    let realPath = absolutePath;
    if (existsSync(absolutePath)) {
      realPath = realpathSync.native(absolutePath);
    } else if (parent !== absolutePath) {
      realPath = join(this.resolveRealPath(parent), basename(absolutePath));
    }
    return process.platform === 'win32' ? realPath.toLowerCase() : realPath;
  }

  /**
   * @param path - a real path.
   * @param directory - a real path.
   * @returns whether `path` is `directory` or lies inside it.
   */
  private isSameOrInside(path: string, directory: string): boolean {
    const relativePath = relative(directory, path);
    return (
      relativePath === '' ||
      (relativePath !== '..' && !relativePath.startsWith(`..${sep}`) && !isAbsolute(relativePath))
    );
  }

  private findWorkspaceFile(directory: string): string | null {
    const found = workspaceFileNames
      .map((name) => join(directory, name))
      .find((candidate) => existsSync(candidate));
    if (found !== undefined) {
      return found;
    }
    const parent = dirname(directory);
    const isLastDirectory = existsSync(join(directory, repositoryMarker)) || parent === directory;
    return isLastDirectory ? null : this.findWorkspaceFile(parent);
  }

  private readWorkspaceFile(workspaceFilePath: string): IWorkspaceFile {
    const file = this.toPosixPath(workspaceFilePath);
    const { data } = this.parseWorkspaceFile(file, this.readWorkspaceFileBytes(workspaceFilePath));
    if (!this.validateWorkspaceFile(data)) {
      throw new WorkspaceFileInvalidException(
        file,
        this.validateWorkspaceFile.errors
          ?.map(
            (error) =>
              `${error.instancePath === '' ? '/' : error.instancePath} ${schemaErrorMessages[error.keyword] ?? error.message ?? 'is not valid'}`,
          )
          .join('; ') ?? 'unknown shape',
      );
    }
    return data;
  }

  /**
   * Reads the workspace file's bytes, turning a file-system refusal (a directory, no permission)
   * into the workspace's own exception, because the path is the user's input.
   */
  private readWorkspaceFileBytes(workspaceFilePath: string): Uint8Array {
    try {
      return readFileSync(workspaceFilePath);
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error)) {
        throw error;
      }
      throw new WorkspaceFileInvalidException(
        this.toPosixPath(workspaceFilePath),
        `it cannot be read (${error.message})`,
      );
    }
  }

  /** Parses the file, turning the parser's plain syntax error into the workspace's own exception. */
  private parseWorkspaceFile(file: string, rawBytes: Uint8Array): IParsedYaml {
    try {
      return this.yamlSourceService.parse(file, rawBytes);
    } catch (error) {
      if (error instanceof YamlSyntaxException) {
        throw new WorkspaceFileInvalidException(file, error.message);
      }
      throw error;
    }
  }

  /** `.stainless/workspace.json` describes its parent directory; the legacy file, its own. */
  private resolveProjectRoot(workspaceFilePath: string): string {
    const workspaceDirectory = dirname(workspaceFilePath);
    return basename(workspaceDirectory) === stainlessDirectoryName
      ? dirname(workspaceDirectory)
      : workspaceDirectory;
  }

  private resolveConfigPath(
    start: string,
    workspaceDirectory: string,
    configFromWorkspace: string | undefined,
  ): string {
    return configFromWorkspace === undefined
      ? this.findConfigFile(start)
      : resolve(workspaceDirectory, configFromWorkspace);
  }

  private findConfigFile(directory: string): string {
    const candidates = readdirSync(directory)
      .filter((name) => configFileNames.includes(name) || name.endsWith(configFileSuffix))
      .sort();
    const [onlyCandidate, ...others] = candidates;
    if (onlyCandidate === undefined) {
      throw new ConfigFileNotFoundException(this.toPosixPath(directory));
    }
    if (others.length > 0) {
      this.stopOnAmbiguousConfig(directory, candidates);
    }
    return join(directory, onlyCandidate);
  }

  private stopOnAmbiguousConfig(directory: string, candidates: readonly string[]): never {
    throw new PipelineStoppedException({
      code: 'Migration/AmbiguousConfigFile',
      severity: DiagnosticSeverity.fatal,
      message: `${this.toPosixPath(directory)} holds more than one config file (${candidates.join(', ')}), and stainlex will not pick one silently.`,
      location: { spec: null, config: null },
      target: null,
      fix: 'Delete all but one, or name the one to use with --config.',
    });
  }

  private resolveSpecPaths(
    start: string,
    specOverrides: readonly string[],
    workspaceDirectory: string,
    workspaceFile: IWorkspaceFile | null,
  ): readonly string[] {
    if (specOverrides.length > 0) {
      return specOverrides.map((specPath) => this.toPosixPath(resolve(start, specPath)));
    }
    const specFromWorkspace = workspaceFile?.openapi_spec;
    if (specFromWorkspace !== undefined) {
      return [this.toPosixPath(resolve(workspaceDirectory, specFromWorkspace))];
    }
    return fallbackSpecNames
      .map((name) => join(start, name))
      .filter((candidate) => existsSync(candidate))
      .slice(0, 1)
      .map((candidate) => this.toPosixPath(candidate));
  }

  private resolveTargetOutputPaths(
    workspaceDirectory: string,
    workspaceFile: IWorkspaceFile | null,
  ): readonly ITargetOutputPath[] {
    return Object.entries(workspaceFile?.targets ?? {}).flatMap(([target, settings]) =>
      settings.output_path === undefined
        ? []
        : [
            {
              target,
              outputPath: this.toPosixPath(resolve(workspaceDirectory, settings.output_path)),
            },
          ],
    );
  }

  /** Paths are POSIX inside the pipeline; only the file writer converts them back (conventions §3). */
  private toPosixPath(path: string): string {
    return path.split(sep).join('/');
  }
}
