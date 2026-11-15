import { GitlabReviewRequestHost } from '@stainlex/repo';

import {
  gitlabApiUrlVariable,
  gitlabMergeRequestIidVariable,
  gitlabProjectPathVariable,
} from '../constants/gitlab-ci.constant.js';
import { PreviewRefMissingException } from '../exceptions/preview-ref-missing.exception.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import type { PreviewCommentRendererService } from './preview-comment-renderer.service.js';

/** The variable that carries the note's token; the adapter reads it, so the action passes it on. */
const tokenVariable = 'GITLAB_TOKEN';

/**
 * Posts the preview's one note on a GitLab merge request (F40 "GitLab"; M6b task 594), through
 * `GitlabReviewRequestHost`.
 *
 * @remarks
 * The note is rendered and posted by `PreviewCommentRendererService` (588), so it carries the same
 * layout, size cap, injection safety and `stainlex:preview` marker as the GitHub comment, and every
 * run of the same merge request updates the one note. The token is `GITLAB_TOKEN` alone: a CI job
 * token is not used (593).
 */
export class GitlabPreviewNoteService {
  /**
   * @param previewCommentRendererService - renders the note and upserts it through the host.
   */
  constructor(private readonly previewCommentRendererService: PreviewCommentRendererService) {}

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
    await this.previewCommentRendererService.upsert(host, iid, comment);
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
}
