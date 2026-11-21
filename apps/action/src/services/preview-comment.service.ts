import type { DiagnosticsDeltaService, DiffReportService, IDiffOutcome } from '@stainlex/core';
import type { CommitMessageService, IBreakingChangeAcknowledgement } from '@stainlex/release';

import { previewCommentSchemaVersion } from '../constants/preview-comment.constant.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import type { IPreviewCommentRequest } from '../interfaces/i-preview-comment-request.js';

/**
 * Composes `preview-comment.json` from a diff of base and head (F40, M6 task 587): the
 * diagnostics the change introduced and fixed, F41's result, and one editable commit-message block
 * per target.
 *
 * @remarks
 * - The delta is `DiagnosticsDeltaService`'s, which `stainlex preview` shares.
 * - The commit message is `CommitMessageService`'s (574), from the SDK-model diff and the breaks the
 *   head acknowledged for that target, so the same change always proposes the same message (P3).
 */
export class PreviewCommentService {
  /**
   * @param diagnosticsDeltaService - splits the two builds' findings into introduced and fixed.
   * @param diffReportService - writes F41's result.
   * @param commitMessageService - writes the deterministic commit message.
   */
  constructor(
    private readonly diagnosticsDeltaService: DiagnosticsDeltaService,
    private readonly diffReportService: DiffReportService,
    private readonly commitMessageService: CommitMessageService,
  ) {}

  /**
   * Writes a proposed commit message.
   *
   * @param outcome - the diff.
   * @param target - the one target the message is for, or `null` for one message for every target.
   * @returns the message: the model diff, and one footer per break the head acknowledged at a
   *   surface symbol of that target, or of any target.
   */
  writeCommitMessage(outcome: IDiffOutcome, target: string | null): string {
    const breaks: IBreakingChangeAcknowledgement[] = outcome.acknowledged.flatMap(
      ({ diagnostic, reason }) => {
        const surface = diagnostic.location.surface;
        const isForTarget = surface !== null && (target === null || surface.target === target);
        return isForTarget ? [{ symbol: surface.symbol, reason }] : [];
      },
    );
    return this.commitMessageService.writeMessage(outcome.modelDiff, breaks);
  }

  /**
   * Composes the comment document.
   *
   * @param request - the diff, the head branch and the target blocks.
   * @returns the document, every key in a fixed order.
   */
  compose(request: IPreviewCommentRequest): IPreviewComment {
    const { outcome } = request;
    return {
      schemaVersion: previewCommentSchemaVersion,
      base: outcome.base,
      headRef: request.headRef,
      diagnostics: this.diagnosticsDeltaService.compare(
        outcome.baseBuildDiagnostics,
        outcome.headBuildDiagnostics,
      ),
      breaking: this.diffReportService.toJsonReport(outcome),
      commitMessage: request.commitMessage,
      targets: request.targets,
    };
  }
}
