import type { IDiagnosticsDelta, IDiffJsonReport } from '@stainlex/core';

/**
 * What `stainlex preview --format json` prints (F40, F42).
 *
 * @remarks
 * A document of its own, keyed as the action's `preview-comment.json` is (`diagnostics`,
 * `breaking`). Keys are written in this order. Its schema is `previewResultSchema`, one of the
 * documents `stainlex schema --result` accepts.
 */
export interface IPreviewJsonReport {
  /** The result schema's version, `cliResultSchemaVersion`. */
  schemaVersion: number;
  /** Whether the run exits `1`: the diff failed, or an introduced finding is at or above `--fail-on`. */
  isFailing: boolean;
  /** The revision the working tree was compared with. */
  base: string;
  /** The findings the working tree introduced and fixed against the base build. */
  diagnostics: IDiagnosticsDelta;
  /** F41's result for the base and the working tree, `stainlex diff --breaking --format json`'s own document. */
  breaking: IDiffJsonReport;
}
