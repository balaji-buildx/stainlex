import type { WorkspaceDiscoveryService } from '@stainlex/config';
import type { IStainlexCore } from '@stainlex/core';
import type { IDiagnosticsModule } from '@stainlex/diagnostics';
import type { GitRepositoryService } from '@stainlex/repo';

import type { ActionInputService } from '../services/action-input.service.js';
import type { CommitMessageFromDiffService } from '../services/commit-message-from-diff.service.js';

/**
 * What the `build` mode runs on (F40; M6 design §3.2.9).
 */
export interface IBuildModeParts {
  /** Builds with `--integrate --push`, and drafts a config with `init` for `guess_config`. */
  stainlexCore: Pick<IStainlexCore, 'build' | 'init'>;
  /** Tells whether the checkout has a config, with the discovery the build itself runs. */
  workspaceDiscoveryService: Pick<WorkspaceDiscoveryService, 'discover'>;
  /** Makes the collector discovery records into. */
  diagnosticsModule: Pick<IDiagnosticsModule, 'createCollector'>;
  /** Raises the Notes for set inputs build mode does not use, and connects to the forge. */
  actionInputService: ActionInputService;
  /** Computes each generated commit's message from the SDK-model diff (F38, task 574). */
  commitMessageFromDiffService: Pick<CommitMessageFromDiffService, 'writeMessages'>;
  /** Finds the checkout's repository root, which the shallow check runs in. */
  gitRepositoryService: Pick<GitRepositoryService, 'resolveTopLevel'>;
  /** Tells a shallow checkout, whose first parent was not fetched, from a first commit. */
  gitHistoryService: Pick<GitRepositoryService['history'], 'isShallow'>;
  /** The checkout the run starts in; the config and spec are found from it. */
  startDirectory: string;
}
