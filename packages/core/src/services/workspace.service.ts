import type { IConfigModule, IWorkspace, IWorkspaceInitRequest } from '@stainlex/config';
import { DomainException, type IDiagnosticsModule } from '@stainlex/diagnostics';

import type { IBuildRequest } from '../interfaces/i-build-request.js';
import type { WorkspaceRelativePathService } from './workspace-relative-path.service.js';

/**
 * Creates and describes the workspace file, for `workspace init` and `workspace status` (F2, F42).
 *
 * @remarks
 * Both return the workspace with every path relative to its root and POSIX-separated (ruling
 * T2a). A deliberate failure is thrown with the paths in its message made relative to the start
 * directory, as every failure before discovery has found the root is.
 */
export class WorkspaceService {
  /**
   * @param configModule - discovery and the workspace file writer.
   * @param diagnosticsModule - the collector discovery records its findings in.
   * @param workspaceRelativePathService - makes the returned and reported paths relative.
   */
  constructor(
    private readonly configModule: IConfigModule,
    private readonly diagnosticsModule: IDiagnosticsModule,
    private readonly workspaceRelativePathService: WorkspaceRelativePathService,
  ) {}

  /**
   * Writes `.stainless/workspace.json` in the request's directory.
   *
   * @param request - the directory, and the spec, config and output paths to name.
   * @returns the workspace the written file describes.
   * @throws DomainException for a refusal: the file exists, more than one spec, no config, or an
   *   overlapping output path.
   */
  initWorkspace(request: IWorkspaceInitRequest): IWorkspace {
    return this.runWithRelativePaths(request.directory, () =>
      this.configModule.workspaceFileWriterService.write(request),
    );
  }

  /**
   * Discovers the workspace a run from the request's directory would use.
   *
   * @param request - where stainlex was run, and the `--config` and `--spec` overrides.
   * @returns the discovered workspace.
   * @throws DomainException when discovery fails: no config, an overlapping output path, or a
   *   workspace file that cannot be read (a `PipelineStoppedException` carrying the Fatal).
   * @remarks
   * Discovery's other findings (the shadowed workspace file Warning, the `project` Note) are not
   * returned; `lint` reports them.
   */
  describeWorkspace(request: IBuildRequest): IWorkspace {
    return this.runWithRelativePaths(request.startDirectory, () =>
      this.configModule.workspaceDiscoveryService.discover(
        request,
        this.diagnosticsModule.createCollector(),
      ),
    );
  }

  /**
   * Runs one workspace step, makes its workspace relative, and rewrites a deliberate failure's
   * paths relative to the start directory before rethrowing it.
   */
  private runWithRelativePaths(startDirectory: string, step: () => IWorkspace): IWorkspace {
    try {
      return this.workspaceRelativePathService.toRelativeWorkspace(step());
    } catch (error) {
      if (error instanceof DomainException) {
        this.workspaceRelativePathService.applyRelativePaths(
          error,
          this.workspaceRelativePathService.createStartScope(startDirectory),
        );
      }
      throw error;
    }
  }
}
