import type { DiffReportService, IDiffOutcome } from '@stainlex/core';
import type { DiagnosticJsonService, IDiagnostic } from '@stainlex/diagnostics';
import type { CommitMessageService, IBreakingChangeAcknowledgement } from '@stainlex/release';

import { previewCommentSchemaVersion } from '../constants/preview-comment.constant.js';
import type { IDiagnosticsDelta } from '../interfaces/i-diagnostics-delta.js';
import type { IPreviewComment } from '../interfaces/i-preview-comment.js';
import type { IPreviewCommentRequest } from '../interfaces/i-preview-comment-request.js';

/**
 * Composes `preview-comment.json` from a diff of base and head (F40, M6 task 587): the
 * diagnostics the change introduced and fixed, F41's result, and one editable commit-message block
 * per target.
 *
 * @remarks
 * - A finding is the same in both builds when its code, severity, target and place are: the file
 *   and JSON pointer in the spec, the file and key path in the config, the target and symbol in the
 *   surface. Never its line, column or message, which move when a change inserts text above it, so
 *   a pre-existing Warning that only moved is neither introduced nor fixed (F40 acceptance 3). Both
 *   sides' paths are relative to their own workspace root, so the base's scratch copy compares
 *   equal.
 * - The commit message is `CommitMessageService`'s (574), from the SDK-model diff and the breaks the
 *   head acknowledged for that target, so the same change always proposes the same message (P3).
 */
export class PreviewCommentService {
  /**
   * @param diagnosticJsonService - puts each diagnostic's keys in F4's order.
   * @param diffReportService - writes F41's result.
   * @param commitMessageService - writes the deterministic commit message.
   */
  constructor(
    private readonly diagnosticJsonService: DiagnosticJsonService,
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
      diagnostics: this.compareDiagnostics(
        outcome.baseBuildDiagnostics,
        outcome.headBuildDiagnostics,
      ),
      breaking: this.diffReportService.toJsonReport(outcome),
      commitMessage: request.commitMessage,
      targets: request.targets,
    };
  }

  /**
   * Splits the two builds' findings into those the change introduced and those it fixed.
   *
   * @param base - the base build's findings.
   * @param head - the head build's findings.
   * @returns the head's findings the base lacks, and the base's the head lacks, each in its own
   *   build's order and in F4's key order.
   */
  private compareDiagnostics(
    base: readonly IDiagnostic[],
    head: readonly IDiagnostic[],
  ): IDiagnosticsDelta {
    const orderedBase = this.diagnosticJsonService.toOrderedDiagnostics(base);
    const orderedHead = this.diagnosticJsonService.toOrderedDiagnostics(head);
    const baseKeys = new Set(orderedBase.map((diagnostic) => this.toIdentityKey(diagnostic)));
    const headKeys = new Set(orderedHead.map((diagnostic) => this.toIdentityKey(diagnostic)));
    return {
      introduced: orderedHead.filter((diagnostic) => !baseKeys.has(this.toIdentityKey(diagnostic))),
      fixed: orderedBase.filter((diagnostic) => !headKeys.has(this.toIdentityKey(diagnostic))),
    };
  }

  /**
   * What makes two builds' findings the same finding: everything but the line, column, message and
   * fix.
   *
   * @returns the identity as one string.
   */
  private toIdentityKey({ code, severity, target, location }: IDiagnostic): string {
    const { spec, config, surface } = location;
    return JSON.stringify([
      code,
      severity,
      target,
      spec === null ? null : [spec.file, spec.jsonPointer],
      config === null ? null : [config.file, config.keyPath],
      surface === null ? null : [surface.target, surface.symbol],
    ]);
  }
}
