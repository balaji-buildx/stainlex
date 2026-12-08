import type { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import type { IFileSystem } from '@stainlex/writer-kit';

/**
 * The services `ExportCheckService` reads exports through.
 */
export interface IExportCheckParts {
  /** Looks files up on disk. */
  fileSystem: IFileSystem;
  /** Reads tags, trees, files and `git cherry` from a repository. */
  gitRepositoryService: GitRepositoryService;
  /** Looks branch and tag refs up. */
  gitBranchService: GitBranchService;
}
