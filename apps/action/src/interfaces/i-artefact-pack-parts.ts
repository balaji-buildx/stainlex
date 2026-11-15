import type { ChildProcessService } from '@stainlex/core';
import type {
  GeneratedBranchService,
  GitBranchService,
  GitRepositoryService,
} from '@stainlex/repo';
import type { IToolchain } from '@stainlex/writer-kit';

/**
 * What packing a preview's artefacts runs on (M6 task 587).
 */
export interface IArtefactPackParts {
  /** Runs npm and uv, never through a shell. */
  childProcessService: ChildProcessService;
  /** Resolves Node, npm's CLI script and uv. */
  toolchain: IToolchain;
  /** Checks the Go preview branch's name and reads branch tips. */
  gitBranchService: GitBranchService;
  /** Commits the Go module onto an existing branch. */
  gitRepositoryService: GitRepositoryService;
  /** Fetches a preview branch `origin` already has, and makes a first commit on a new one. */
  generatedBranchService: GeneratedBranchService;
}
