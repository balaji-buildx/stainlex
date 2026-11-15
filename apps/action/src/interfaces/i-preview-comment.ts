import type { IDiffJsonReport } from '@stainlex/core';

import type { IDiagnosticsDelta } from './i-diagnostics-delta.js';
import type { IPreviewTarget } from './i-preview-target.js';

/**
 * `preview-comment.json`: everything the one pull-request comment shows, as data (F40, M6 task
 * 587). The renderer (588) turns it into Markdown, and the privileged fork-safe job (589) validates
 * it against `previewCommentSchema` before posting.
 *
 * @remarks
 * The layout is stainlex's own: Stainless's comment is rendered by its hosted service and its data
 * is not a public format (UNCONFIRMED; F40 names only what the comment shows).
 */
export interface IPreviewComment {
  /** The comment document's version, `previewCommentSchemaVersion`. */
  schemaVersion: number;
  /** The base revision the head was compared with. */
  base: string;
  /** The pull request's head branch, `GITHUB_HEAD_REF`. */
  headRef: string;
  /** The diagnostics the change introduced and fixed. */
  diagnostics: IDiagnosticsDelta;
  /**
   * F41's result: the SDK diff (surface changes and SDK-model diff), the breaks and the baseline
   * checks, exactly the `stainlex diff --breaking --format json` document.
   */
  breaking: IDiffJsonReport;
  /**
   * The one proposed commit message for every SDK under `multiple_commit_messages: false`, else
   * `null` and each target carries its own.
   */
  commitMessage: string | null;
  /** One block per target the head wrote, in target order. */
  targets: readonly IPreviewTarget[];
}
