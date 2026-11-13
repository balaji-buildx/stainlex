import { GitBranchService, GitRepositoryService } from '@stainlex/repo';
import { NodeFileSystem } from '@stainlex/writer-kit';

import type { IExportCheckParts } from '../interfaces/i-export-check-parts.js';
import { gitExecutable, SpawnProcessRunner } from './git-process-runner.spec-support.js';

const runner = new SpawnProcessRunner();

/** The export check's real file system and git services, for specs that build the migrate module. */
export const exportCheckParts: IExportCheckParts = {
  fileSystem: new NodeFileSystem(),
  gitRepositoryService: new GitRepositoryService(runner, gitExecutable),
  gitBranchService: new GitBranchService(runner, gitExecutable),
};
