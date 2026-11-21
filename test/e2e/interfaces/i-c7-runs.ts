import type { IActionModeOutcome } from '../../../apps/action/src/interfaces/i-action-mode-outcome.js';
import type { IPreviewComment } from '../../../apps/action/src/interfaces/i-preview-comment.js';
import type { IReleaseEvent } from '../../../apps/action/src/interfaces/i-release-event.js';

import type { IScriptedGithubApi } from '../../support/interfaces/i-scripted-github-api.js';

/** The forge a run talks to: the scripted API and the repository the run is in. */
export interface IC7Forge {
  /** `owner/repo`. */
  readonly repository: string;
  /** The scripted GitHub API. */
  readonly api: IScriptedGithubApi;
}

/** What the preview run left: its outcome and the comment document it wrote (M6 task 597). */
export interface IC7PreviewRun {
  readonly outcome: IActionModeOutcome;
  readonly comment: IPreviewComment;
}

/** The `pull_request` event of a merged pull request, as merge mode reads it. */
export interface IC7MergeEvent {
  readonly pull_request: {
    readonly number: number;
    readonly merged: boolean;
    readonly merge_commit_sha: string;
  };
}

/** One run of the release mode in the SDK checkout. */
export interface IC7ReleaseRun {
  /** The SDK repository's checkout. */
  readonly sdkCheckout: string;
  /** The `stainless.yml` naming the SDK repository. */
  readonly configPath: string;
  /** `owner/repo` of the SDK repository on the forge. */
  readonly repository: string;
  /** The event that starts the run. */
  readonly event: IReleaseEvent;
  /** The event file's name. */
  readonly name: string;
}
