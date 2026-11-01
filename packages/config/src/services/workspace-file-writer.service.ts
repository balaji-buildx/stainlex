import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import {
  stainlessWorkspaceFileName,
  workspaceFileNames,
} from '../constants/workspace-file-names.constant.js';
import { TooManyWorkspaceSpecsException } from '../exceptions/too-many-workspace-specs.exception.js';
import { WorkspaceFileExistsException } from '../exceptions/workspace-file-exists.exception.js';
import type { IWorkspace } from '../interfaces/i-workspace.js';
import type { IWorkspaceFile } from '../interfaces/i-workspace-file.js';
import type { IWorkspaceInitRequest } from '../interfaces/i-workspace-init-request.js';
import type { WorkspaceDiscoveryService } from './workspace-discovery.service.js';

/**
 * Writes `.stainless/workspace.json` for `workspace init` (F2, F42).
 *
 * @remarks
 * - It never overwrites. Any workspace file already in the directory is refused, and the new file
 *   is created with the exclusive flag, so a file that appears between the check and the write is
 *   refused too and left untouched.
 * - The spec and the config default to F2's fallback files, found by discovery's own search, and
 *   the output paths pass discovery's overlap guard before anything is written. So the file says
 *   what discovery would have found, and discovery reads it back unchanged.
 * - Every path in the file is relative to the file and POSIX-separated (S14, ruling G31). Keys are
 *   written in the order S14 documents them, two-space indented with a final LF (P3).
 */
export class WorkspaceFileWriterService {
  /**
   * @param workspaceDiscoveryService - the fallback search and the overlap guard.
   */
  constructor(private readonly workspaceDiscoveryService: WorkspaceDiscoveryService) {}

  /**
   * Writes the workspace file.
   *
   * @param request - the directory, and the spec, config and output paths to name.
   * @returns the workspace the file describes, every path absolute and POSIX, as discovery would
   *   return it.
   * @throws WorkspaceFileExistsException when the directory already holds a workspace file.
   * @throws TooManyWorkspaceSpecsException when more than one spec is given.
   * @throws ConfigFileNotFoundException when no config is named and the directory holds none.
   * @throws PipelineStoppedException carrying `Migration/AmbiguousConfigFile` when no config is
   *   named and the directory holds several.
   * @throws OutputPathOverlapException when an output path is, or contains, the project or one of
   *   its inputs.
   */
  write(request: IWorkspaceInitRequest): IWorkspace {
    const directory = resolve(request.directory);
    this.assertNoWorkspaceFile(directory);
    const workspaceFilePath = join(directory, stainlessWorkspaceFileName);
    const workspace: IWorkspace = {
      rootDirectory: this.toPosixPath(directory),
      workspaceFilePath: this.toPosixPath(workspaceFilePath),
      specPaths: this.resolveSpecPaths(directory, request.specPaths),
      configPath: this.toPosixPath(
        request.configPath === null
          ? this.workspaceDiscoveryService.findConfigFile(directory)
          : resolve(directory, request.configPath),
      ),
      targetOutputPaths: request.targetOutputPaths.map((targetOutputPath) => ({
        target: targetOutputPath.target,
        outputPath: this.toPosixPath(resolve(directory, targetOutputPath.outputPath)),
      })),
      generatorVersion: null,
      generatorVersionLocation: null,
    };
    this.workspaceDiscoveryService.assertOutputPathsApart(workspace, directory);
    const workspaceFile = this.toWorkspaceFile(workspace, dirname(workspaceFilePath));
    this.createFile(workspaceFilePath, `${JSON.stringify(workspaceFile, null, 2)}\n`);
    return workspace;
  }

  /**
   * @throws WorkspaceFileExistsException naming the first workspace file in the directory.
   */
  private assertNoWorkspaceFile(directory: string): void {
    const existingPath = workspaceFileNames
      .map((name) => join(directory, name))
      .find((candidate) => existsSync(candidate));
    if (existingPath !== undefined) {
      throw new WorkspaceFileExistsException(this.toPosixPath(existingPath));
    }
  }

  /**
   * The named spec, or F2's fallback spec, or none.
   *
   * @throws TooManyWorkspaceSpecsException when more than one spec is named.
   */
  private resolveSpecPaths(directory: string, specPaths: readonly string[]): readonly string[] {
    const [specPath, ...others] = specPaths;
    if (others.length > 0) {
      throw new TooManyWorkspaceSpecsException(specPaths.length);
    }
    if (specPath !== undefined) {
      return [this.toPosixPath(resolve(directory, specPath))];
    }
    const fallbackSpecPath = this.workspaceDiscoveryService.findFallbackSpecPath(directory);
    return fallbackSpecPath === null ? [] : [fallbackSpecPath];
  }

  /**
   * The file's keys, each path relative to the file's directory. `openapi_spec` is left out when
   * there is no spec, and `targets` when there is no output path.
   */
  private toWorkspaceFile(workspace: IWorkspace, fileDirectory: string): IWorkspaceFile {
    const [specPath] = workspace.specPaths;
    const toFileRelative = (path: string): string =>
      relative(fileDirectory, path).split(sep).join('/');
    const workspaceFile: IWorkspaceFile = {};
    if (specPath !== undefined) {
      workspaceFile.openapi_spec = toFileRelative(specPath);
    }
    workspaceFile.stainless_config = toFileRelative(workspace.configPath);
    if (workspace.targetOutputPaths.length > 0) {
      workspaceFile.targets = Object.fromEntries(
        workspace.targetOutputPaths.map((targetOutputPath) => [
          targetOutputPath.target,
          { output_path: toFileRelative(targetOutputPath.outputPath) },
        ]),
      );
    }
    return workspaceFile;
  }

  /**
   * Creates the file, refusing one that already exists.
   *
   * @throws WorkspaceFileExistsException when the file appeared after the check.
   */
  private createFile(path: string, text: string): void {
    mkdirSync(dirname(path), { recursive: true });
    try {
      writeFileSync(path, text, { flag: 'wx' });
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
        throw new WorkspaceFileExistsException(this.toPosixPath(path));
      }
      throw error;
    }
  }

  /** Paths are POSIX inside the pipeline (conventions §3). */
  private toPosixPath(path: string): string {
    return path.split(sep).join('/');
  }
}
