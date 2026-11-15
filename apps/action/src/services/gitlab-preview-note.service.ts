import { GitlabReviewRequestHost } from '@stainlex/repo';

import {
  gitlabApiUrlVariable,
  gitlabMergeRequestIidVariable,
  gitlabProjectPathVariable,
} from '../constants/gitlab-ci.constant.js';
import { previewCommentMarker } from '../constants/preview-comment.constant.js';
import { PreviewRefMissingException } from '../exceptions/preview-ref-missing.exception.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';

/** The variable that carries the note's token; the adapter reads it, so the action passes it on. */
const tokenVariable = 'GITLAB_TOKEN';

/**
 * Posts the preview's one note on a GitLab merge request (F40 "GitLab"; M6b task 594), through
 * `GitlabReviewRequestHost`.
 *
 * @remarks
 * The note is found by `previewCommentMarker` and updated in place, so every run of the same merge
 * request leaves one note. The token is `GITLAB_TOKEN` alone: a CI job token is not used (593).
 * The body is an interim summary. The comment renderer (588) replaces `toBody`, with the editable
 * commit-message blocks, and reuses the marker.
 */
export class GitlabPreviewNoteService {
  /**
   * Creates or updates the preview note.
   *
   * @param environment - the merge request pipeline's variables.
   * @param comment - the document the preview wrote.
   * @throws PreviewRefMissingException when the project path or the merge request number is unset.
   * @throws ForgeTokenMissingException when `GITLAB_TOKEN` is unset.
   * @throws ForgeRequestFailedException when GitLab refuses the request.
   */
  async upsertNote(environment: NodeJS.ProcessEnv, comment: IPreviewComment): Promise<void> {
    const host = new GitlabReviewRequestHost({
      projectPath: this.requireVariable(environment, gitlabProjectPathVariable, 'the project path'),
      tokenInput: undefined,
      environmentToken: environment[tokenVariable],
      apiBaseUrl: this.readOptionalVariable(environment, gitlabApiUrlVariable),
    });
    const iid = this.requireVariable(
      environment,
      gitlabMergeRequestIidVariable,
      'the merge request number',
    );
    await host.upsertComment(iid, previewCommentMarker, this.toBody(comment));
  }

  private readOptionalVariable(environment: NodeJS.ProcessEnv, name: string): string | undefined {
    const value = environment[name];
    return value === '' ? undefined : value;
  }

  private requireVariable(environment: NodeJS.ProcessEnv, name: string, missing: string): string {
    const value = this.readOptionalVariable(environment, name);
    if (value === undefined) {
      throw new PreviewRefMissingException(missing, [name]);
    }
    return value;
  }

  /** Renders the interim note: the revisions, the findings' counts and each target's artefact. */
  private toBody(comment: IPreviewComment): string {
    const rows = comment.targets.map(({ target, artefact }) => {
      if (artefact === null) {
        return `| ${target} | not packed | |`;
      }
      const location =
        artefact.commit === null
          ? artefact.files.join(', ')
          : `${artefact.branch ?? ''}@${artefact.commit}`;
      return `| ${target} | ${artefact.kind} | ${location} |`;
    });
    const introduced = String(comment.diagnostics.introduced.length);
    const fixed = String(comment.diagnostics.fixed.length);
    const breaking = String(comment.breaking.diagnostics.length);
    return [
      `### SDK preview: \`${comment.headRef}\` against \`${comment.base}\``,
      '',
      `Diagnostics introduced: ${introduced}. Fixed: ${fixed}. Unacknowledged breaking changes: ${breaking}.`,
      '',
      '| Target | Artefact | Where |',
      '| --- | --- | --- |',
      ...rows,
      '',
    ].join('\n');
  }
}
