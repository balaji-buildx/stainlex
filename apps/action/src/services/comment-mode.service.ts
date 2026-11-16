import { open, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import { DiagnosticSeverity, DomainException, type IDiagnostic } from '@stainlex/diagnostics';
import { GithubGitHost, ReviewRequestState, type IReviewRequestHost } from '@stainlex/repo';
import { Ajv, type ValidateFunction } from 'ajv';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import { commentModeInputs, previewTriggerEvent } from '../constants/comment-mode.constant.js';
import {
  defaultPreviewDirectoryName,
  previewCommentFileName,
} from '../constants/preview-comment.constant.js';
import { previewDocumentMaxBytes } from '../constants/preview-comment-markdown.constant.js';
import { repositoryVariable } from '../constants/sync-mode.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { PreviewCommentRefusedException } from '../exceptions/preview-comment-refused.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import type {
  IWorkflowRunEvent,
  IWorkflowRunEventRun,
} from '../interfaces/i-workflow-run-event.js';
import { previewCommentSchema } from '../schemas/preview-comment.schema.js';
import type { ActionInputService } from './action-input.service.js';
import type { PreviewCommentRendererService } from './preview-comment-renderer.service.js';

/**
 * The `comment` mode: the privileged half of a fork-safe preview (F40 "Safety"; M6 design §3.2.9;
 * task 589). It runs in the `workflow_run` job that follows the unprivileged `pull_request`
 * preview, reads the comment document that job uploaded, and upserts the one preview comment.
 *
 * @remarks
 * - It never checks out or runs the pull request's code; the document is its only input from the
 *   pull request, and it is untrusted, since a fork's build wrote it. Before any request reaches the
 *   forge, the document must be at most `previewDocumentMaxBytes` (checked before it is read whole),
 *   parse as JSON, validate against `previewCommentSchema` (closed, every key required), and name
 *   the branch the run built as its `headRef`. Anything else raises
 *   `PreviewCommentRefusedException` and posts nothing. No document in `output_dir` posts nothing
 *   and raises the `Action/PreviewCommentNotPosted` Note, exit 0. (The generated workflow does not
 *   run this mode when the preview uploaded no document, under `make_comment: false`.)
 * - Which pull request to comment on comes from the trusted event alone, never from the document:
 *   the one open pull request from `<head owner>:<head branch>` whose head is still the run's
 *   `head_sha`, for a fork's branch and this repository's alike. A run that finished after a newer
 *   push, or after the pull request closed, finds none: it posts nothing and raises
 *   `Action/PreviewCommentNotPosted` (exit 0), so a late, older run never overwrites the newer
 *   comment (and the commit messages `merge` reads back). Two open pull requests from the same
 *   branch at that commit are refused. The event's own `pull_requests` is not used: GitHub is widely
 *   reported to leave it empty for a run started from a fork (UNCONFIRMED), and it does not say
 *   whether the pull request has moved on.
 * - The event's fields follow the pinned webhook schema (`IWorkflowRunEvent`).
 */
export class CommentModeService implements IActionModeRunner {
  /** The compiled schema of the comment document. */
  private readonly validateDocument: ValidateFunction<IPreviewComment> = new Ajv({
    allErrors: false,
  }).compile(previewCommentSchema);

  /**
   * @param actionInputService - raises the Notes for set inputs the mode does not use, and reads
   *   the GitHub host's settings.
   * @param rendererService - renders and upserts the comment.
   */
  constructor(
    private readonly actionInputService: ActionInputService,
    private readonly rendererService: PreviewCommentRendererService,
  ) {}

  /** {@inheritDoc IActionModeRunner.run} */
  async run(inputs: IActionInputs, environment: NodeJS.ProcessEnv): Promise<IActionModeOutcome> {
    const diagnostics = this.actionInputService.toUnusedInputNotes(
      inputs,
      ActionMode.comment,
      commentModeInputs,
    );
    try {
      diagnostics.push(...(await this.postComment(inputs, environment)));
      return { diagnostics, error: null };
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics, error };
      }
      throw error;
    }
  }

  /**
   * Validates the document against the run, finds the pull request and upserts the comment.
   *
   * @returns nothing when the comment was posted; `Action/PreviewCommentNotPosted` when there was
   *   no document or no open pull request at the run's head commit.
   * @throws PreviewCommentRefusedException when anything cannot be trusted.
   */
  private async postComment(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): Promise<IDiagnostic[]> {
    const run = await this.readRun(environment);
    const comment = await this.readDocument(inputs, environment);
    if (comment === null) {
      return [this.toNotPostedNote(`no \`${previewCommentFileName}\` was downloaded`)];
    }
    if (comment.headRef !== run.head_branch) {
      throw new PreviewCommentRefusedException(
        `the document is about \`${comment.headRef}\`, but the run built \`${String(run.head_branch)}\``,
      );
    }
    const repository = this.requireVariable(environment, repositoryVariable);
    const host = new GithubGitHost(
      this.actionInputService.toGithubHostSettings(repository, inputs, environment),
    );
    const requestId = await this.resolveRequestId(host, run);
    if (requestId === null) {
      return [
        this.toNotPostedNote(
          `no open pull request from \`${String(run.head_branch)}\` is still at ${run.head_sha}`,
        ),
      ];
    }
    await this.rendererService.upsert(host, requestId, comment);
    return [];
  }

  /**
   * The Note for a run that posted nothing and is not a failure.
   *
   * @param reason - why nothing was posted.
   */
  private toNotPostedNote(reason: string): IDiagnostic {
    return {
      code: 'Action/PreviewCommentNotPosted',
      severity: DiagnosticSeverity.note,
      message: `The preview comment was not posted: ${reason}.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
  }

  /**
   * Reads the `workflow_run` event the runner wrote.
   *
   * @throws PreviewCommentRefusedException when there is no event, or no pull request started the run.
   */
  private async readRun(environment: NodeJS.ProcessEnv): Promise<IWorkflowRunEventRun> {
    const eventPath = this.requireVariable(environment, eventPathVariable);
    const event = JSON.parse(await readFile(eventPath, 'utf8')) as IWorkflowRunEvent;
    const run = event.workflow_run;
    if (run.event !== previewTriggerEvent) {
      throw new PreviewCommentRefusedException(
        `the run was started by \`${run.event}\`, not by \`${previewTriggerEvent}\``,
      );
    }
    return run;
  }

  /**
   * Reads and validates the downloaded document: the size first, then JSON, then the schema.
   *
   * @returns the document, or `null` when none was downloaded.
   * @throws PreviewCommentRefusedException when it is too large, not JSON or invalid.
   */
  private async readDocument(
    inputs: IActionInputs,
    environment: NodeJS.ProcessEnv,
  ): Promise<IPreviewComment | null> {
    const workspace = environment.GITHUB_WORKSPACE ?? process.cwd();
    const directory = resolve(
      workspace,
      inputs.values.get('output_dir') ?? defaultPreviewDirectoryName,
    );
    const text = await this.readBoundedText(join(directory, previewCommentFileName));
    return text === null ? null : this.parseDocument(text);
  }

  /**
   * Parses the document and checks it against `previewCommentSchema`.
   *
   * @throws PreviewCommentRefusedException when it is not JSON or does not match.
   */
  private parseDocument(text: string): IPreviewComment {
    let document: unknown;
    try {
      document = JSON.parse(text);
    } catch {
      throw new PreviewCommentRefusedException(`\`${previewCommentFileName}\` is not JSON`);
    }
    if (!this.validateDocument(document)) {
      const [firstError] = this.validateDocument.errors ?? [];
      throw new PreviewCommentRefusedException(
        `\`${previewCommentFileName}\` does not match its schema at \`${firstError?.instancePath ?? ''}\`: ${firstError?.message ?? 'invalid'}`,
      );
    }
    return document;
  }

  /**
   * Reads a file of at most `previewDocumentMaxBytes`, refusing a larger one before reading it whole.
   *
   * @returns the text, or `null` when there is no file (`ENOENT`); any other failure to open or
   *   read it is thrown as it is, so it fails the run rather than reading as no document.
   * @throws PreviewCommentRefusedException when it is too large.
   */
  private async readBoundedText(path: string): Promise<string | null> {
    const handle = await open(path, 'r').catch((error: unknown) => {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return null;
      }
      throw error;
    });
    if (handle === null) {
      return null;
    }
    try {
      const { size } = await handle.stat();
      this.assertWithinCap(size);
      const bytes = await handle.readFile();
      this.assertWithinCap(bytes.length);
      return bytes.toString('utf8');
    } finally {
      await handle.close();
    }
  }

  /**
   * Finds the pull request the run built, from the event alone.
   *
   * @returns its identifier, or `null` when no open pull request is at the run's head commit.
   * @throws PreviewCommentRefusedException when more than one is, or when the event names no head
   *   owner, before any request.
   */
  private async resolveRequestId(
    host: IReviewRequestHost,
    run: IWorkflowRunEventRun,
  ): Promise<string | null> {
    const headOwner = run.head_repository.owner?.login ?? '';
    if (headOwner === '') {
      throw new PreviewCommentRefusedException('the run names no head repository owner');
    }
    const requests = await host.listReviewRequests(`${headOwner}:${run.head_branch ?? ''}`);
    const matching = requests.filter(
      (request) => request.state === ReviewRequestState.open && request.headCommit === run.head_sha,
    );
    const [request] = matching;
    if (request === undefined) {
      return null;
    }
    if (matching.length > 1) {
      throw new PreviewCommentRefusedException(
        `more than one open pull request from \`${headOwner}:${String(run.head_branch)}\` is at ${run.head_sha}`,
      );
    }
    return request.id;
  }

  /**
   * Refuses a document above the cap: checked on the file's size before it is read, and on the bytes
   * read, in case it grew in between.
   *
   * @throws PreviewCommentRefusedException when `size` is above `previewDocumentMaxBytes`.
   */
  private assertWithinCap(size: number): void {
    if (size > previewDocumentMaxBytes) {
      throw new PreviewCommentRefusedException(
        `\`${previewCommentFileName}\` is ${String(size)} bytes, above the ${String(previewDocumentMaxBytes)}-byte cap`,
      );
    }
  }

  private requireVariable(environment: NodeJS.ProcessEnv, name: string): string {
    const value = environment[name] ?? '';
    if (value === '') {
      throw new PreviewCommentRefusedException(`\`${name}\` is not set`);
    }
    return value;
  }
}
