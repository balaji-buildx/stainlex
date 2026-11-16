import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import type { IDiffRequest } from '@stainlex/core';
import { DiagnosticSeverity, DomainException, type IDiagnostic } from '@stainlex/diagnostics';

import { eventPathVariable } from '../constants/build-mode.constant.js';
import {
  defaultPreviewDirectoryName,
  diffResultFileName,
  previewCommentFileName,
  previewModeInputs,
  previewSdkDirectoryName,
} from '../constants/preview-comment.constant.js';
import { ActionMode } from '../enums/action-mode.enum.js';
import { PreviewRefMissingException } from '../exceptions/preview-ref-missing.exception.js';
import type { IActionInputs } from '../interfaces/i-action-inputs.js';
import type { IActionModeOutcome } from '../interfaces/i-action-mode-outcome.js';
import type { IActionModeRunner } from '../interfaces/i-action-mode-runner.js';
import type { IPreviewCommentRequest } from '../interfaces/i-preview-comment-request.js';
import type { IPreviewContext } from '../interfaces/i-preview-context.js';
import type { IPreviewModeParts } from '../interfaces/i-preview-mode-parts.js';
import type { IPreviewTarget } from '../interfaces/i-preview-target.js';
import type { IPullRequestEvent } from '../interfaces/i-pull-request-event.js';

/** Where the base revision is read from, in order: the two inputs, then GitHub's variable. */
const baseRevisionSources = ['base_revision', 'base_branch', 'GITHUB_BASE_REF'];

/**
 * The `preview` mode (F40, M6 design §3.2.9): on a pull request, builds the base and the head,
 * reports the diagnostics delta, the SDK diff and F41's result, packs each target's artefact and
 * writes `preview-comment.json`.
 *
 * @remarks
 * - The base and the head are built and compared once, by `stainlex diff --breaking`'s own pipeline
 *   (544), the head being the checked-out working tree, so F41's result here is that command's
 *   document, byte for byte (`diff-result.json`, F41 acceptance 4).
 * - Each target's baseline compile check reads that target's own SDK repository: its workspace
 *   output path when that is a git repository (F37's production clone). A target without one is
 *   checked against its own base build's tests, never another target's repository.
 * - The head's SDKs are kept under `<output>/sdk/` for packing; the base's are not.
 * - The base revision is `base_revision`, else `base_branch`, else `GITHUB_BASE_REF`; the head branch
 *   is `GITHUB_HEAD_REF`. GitHub sets both variables only on `pull_request` and
 *   `pull_request_target` events (GitHub's default environment variables reference; not a pinned
 *   read, so UNCONFIRMED). Neither is guessed. The workspace is `GITHUB_WORKSPACE`, or the current
 *   directory for a run outside Actions.
 * - `multiple_commit_messages` (585's meaning: one editable commit message per SDK) gives one block
 *   per target when `true` and unset, and one block for every SDK when `false`. Per target when
 *   unset is a stainlex choice, UNCONFIRMED: the upstream action documents no default.
 * - `make_comment: false` composes the comment, for its diagnostics, but does not write
 *   `preview-comment.json`, so the workflow uploads nothing and the comment job posts nothing.
 *   Unset behaves as `true` (a stainlex choice, UNCONFIRMED).
 * - The diagnostics `fail_on` judges are an `Action/InputNotUsed` Note per set input preview does
 *   not use, the breaks the head did not acknowledge, the diagnostics the change introduced and
 *   each artefact that could not be packed. A deliberate failure is returned as the outcome's
 *   `error`, with the Notes.
 * - On a pull request from a fork (the event's head repository is not its base repository), it
 *   raises `Action/ForkPreviewReadOnly`: the run has no write token, so the preview is the CI
 *   artefacts and the comment document only, no preview branch is pushed, and the separate
 *   `workflow_run` job posts the comment (F40 "Safety", task 589). The mode itself never calls the
 *   forge, so a fork's run makes no request at all.
 */
export class PreviewModeService implements IActionModeRunner {
  /**
   * @param parts - the pipeline, the report, comment and input services and the packer.
   */
  constructor(private readonly parts: IPreviewModeParts) {}

  /** {@inheritDoc IActionModeRunner.run} */
  async run(inputs: IActionInputs, environment: NodeJS.ProcessEnv): Promise<IActionModeOutcome> {
    const notes = this.parts.actionInputService.toUnusedInputNotes(
      inputs,
      ActionMode.preview,
      previewModeInputs,
    );
    try {
      const diagnostics = await this.preview(this.resolveContext(inputs, environment));
      const forkNotes = await this.resolveForkNotes(environment);
      return { diagnostics: [...notes, ...diagnostics, ...forkNotes], error: null };
    } catch (error) {
      if (error instanceof DomainException) {
        return { diagnostics: notes, error };
      }
      throw error;
    }
  }

  /**
   * Tells a fork's pull request from the event the runner wrote.
   *
   * @returns `Action/ForkPreviewReadOnly` when the head repository is not the base repository;
   *   nothing for a pull request in the same repository or a run with no pull request event.
   */
  private async resolveForkNotes(environment: NodeJS.ProcessEnv): Promise<IDiagnostic[]> {
    const eventPath = this.readVariable(environment, eventPathVariable);
    if (eventPath === undefined) {
      return [];
    }
    const event = JSON.parse(await readFile(eventPath, 'utf8')) as IPullRequestEvent;
    const pull = event.pull_request;
    if (pull === undefined || pull.head.repo.full_name === pull.base.repo.full_name) {
      return [];
    }
    return [
      {
        code: 'Action/ForkPreviewReadOnly',
        severity: DiagnosticSeverity.note,
        message:
          `This pull request comes from the fork \`${pull.head.repo.full_name}\`, so its preview ran ` +
          'without write tokens: it produced the CI artefacts and the comment document only, and no ' +
          'preview branch was pushed.',
        location: { spec: null, config: null, surface: null },
        target: null,
        fix: 'Add the generated preview comment workflow, which posts the comment from a separate job.',
      },
    ];
  }

  /**
   * Diffs, packs and writes the two documents.
   *
   * @returns the breaks, the introduced diagnostics and the packing failures.
   */
  private async preview(context: IPreviewContext): Promise<readonly IDiagnostic[]> {
    const outcome = await this.parts.stainlexCore.diff(context.diffRequest);
    await mkdir(context.previewDirectory, { recursive: true });
    await writeFile(
      join(context.previewDirectory, diffResultFileName),
      this.parts.diffReportService.renderJson(outcome),
    );
    const { previewCommentService, artefactPackService } = this.parts;
    const { isCommitMessagePerTarget } = context;
    const combinedMessage = previewCommentService.writeCommitMessage(outcome, null);
    const packDiagnostics: IDiagnostic[] = [];
    const targets: IPreviewTarget[] = [];
    for (const { target } of outcome.targets) {
      const packMessage = isCommitMessagePerTarget
        ? previewCommentService.writeCommitMessage(outcome, target)
        : combinedMessage;
      const packOutcome = await artefactPackService.pack({
        target,
        outputDirectory: join(context.previewDirectory, previewSdkDirectoryName, target),
        previewDirectory: context.previewDirectory,
        headRef: context.headRef,
        repositoryPath: context.outputPathByTarget.get(target) ?? null,
        commitMessage: packMessage,
      });
      targets.push({
        target,
        commitMessage: isCommitMessagePerTarget ? packMessage : null,
        artefact: packOutcome.artefact,
      });
      packDiagnostics.push(...packOutcome.diagnostics);
    }
    const request: IPreviewCommentRequest = {
      outcome,
      headRef: context.headRef,
      commitMessage: isCommitMessagePerTarget ? null : combinedMessage,
      targets,
    };
    return this.writeComment(context, request, packDiagnostics);
  }

  /**
   * Writes `preview-comment.json`, unless `make_comment` is `false`.
   *
   * @returns the unacknowledged breaks, the introduced diagnostics and the packing failures.
   */
  private async writeComment(
    context: IPreviewContext,
    request: IPreviewCommentRequest,
    packDiagnostics: readonly IDiagnostic[],
  ): Promise<readonly IDiagnostic[]> {
    const comment = this.parts.previewCommentService.compose(request);
    if (context.isCommentWritten) {
      await writeFile(
        join(context.previewDirectory, previewCommentFileName),
        `${JSON.stringify(comment, null, 2)}\n`,
      );
    }
    return [...comment.breaking.diagnostics, ...comment.diagnostics.introduced, ...packDiagnostics];
  }

  /**
   * Reads the workspace, the revisions, the output directory and each target's SDK repository.
   *
   * @throws PreviewRefMissingException when there is no base revision or no head branch.
   */
  private resolveContext(inputs: IActionInputs, environment: NodeJS.ProcessEnv): IPreviewContext {
    const startDirectory = this.readVariable(environment, 'GITHUB_WORKSPACE') ?? process.cwd();
    const base = this.resolveBase(inputs, environment);
    const headRef = this.readVariable(environment, 'GITHUB_HEAD_REF');
    if (headRef === undefined) {
      throw new PreviewRefMissingException('the head branch', ['GITHUB_HEAD_REF']);
    }
    const previewDirectory = resolve(
      startDirectory,
      inputs.values.get('output_dir') ?? defaultPreviewDirectoryName,
    );
    const specPath = inputs.values.get('oas_path');
    const diffRequest: IDiffRequest = {
      startDirectory,
      configOverride: inputs.values.get('config_path') ?? null,
      specOverrides: specPath === undefined ? [] : [specPath],
      isVerbose: false,
      allowRemoteRefs: false,
      failOn: inputs.failOn,
      base,
      head: null,
      isBreaking: true,
      sdkRepository: null,
      headOutputRoot: join(previewDirectory, previewSdkDirectoryName),
    };
    const outputPathByTarget = this.resolveOutputPaths(diffRequest);
    return {
      diffRequest: {
        ...diffRequest,
        sdkRepositoryByTarget: new Map(
          [...outputPathByTarget].filter(([, path]) => existsSync(join(path, '.git'))),
        ),
      },
      headRef,
      previewDirectory,
      outputPathByTarget,
      isCommitMessagePerTarget: inputs.multipleCommitMessages ?? true,
      isCommentWritten: inputs.makeComment,
    };
  }

  /**
   * Picks the base revision: `base_revision`, else `base_branch`, else `GITHUB_BASE_REF`.
   *
   * @throws PreviewRefMissingException when none is set.
   */
  private resolveBase(inputs: IActionInputs, environment: NodeJS.ProcessEnv): string {
    const base =
      inputs.values.get('base_revision') ??
      inputs.values.get('base_branch') ??
      this.readVariable(environment, 'GITHUB_BASE_REF');
    if (base === undefined) {
      throw new PreviewRefMissingException('a base revision', baseRevisionSources);
    }
    return base;
  }

  /**
   * Finds each target's workspace output path, resolved against the workspace root the paths are
   * relative to (which is not the start directory when the workspace file sits above it).
   *
   * @returns the absolute output path of each target the workspace names, by target.
   */
  private resolveOutputPaths(request: IDiffRequest): ReadonlyMap<string, string> {
    const { workspace, rootDirectory } = this.parts.stainlexCore.describeWorkspace({
      ...request,
      isTestStepSkipped: true,
      isIntegrating: false,
      isPushing: false,
      isResuming: false,
    });
    return new Map(
      workspace.targetOutputPaths.map(({ target, outputPath }) => [
        target,
        resolve(rootDirectory, outputPath),
      ]),
    );
  }

  /**
   * Reads one environment variable; empty is absent.
   *
   * @returns its value, or `undefined`.
   */
  private readVariable(environment: NodeJS.ProcessEnv, name: string): string | undefined {
    const value = environment[name];
    return value === undefined || value === '' ? undefined : value;
  }
}
