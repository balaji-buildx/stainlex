import type { FailOnPolicyService } from '@stainlex/diagnostics';

import type { DiagnosticsDeltaService } from '../services/diagnostics-delta.service.js';
import type { IDiffOutcome } from './i-diff-outcome.js';
import type { IDiffRequest } from './i-diff-request.js';
import type { IPreviewRequest } from './i-preview-request.js';

/**
 * The collaborators of `PreviewService`, grouped so the constructor stays within the parameter cap.
 */
export interface IPreviewParts {
  /** Builds and compares base and head: the pipeline's `diff`. */
  diff: (request: IDiffRequest) => Promise<IDiffOutcome>;
  /** Finds the base revision when none is named: `PreviewBaseService.resolveBase`. */
  resolveBase: (request: IPreviewRequest) => Promise<string>;
  /** Splits the two builds' findings into introduced and fixed. */
  diagnosticsDeltaService: DiagnosticsDeltaService;
  /** Judges the introduced findings against `--fail-on`. */
  failOnPolicyService: FailOnPolicyService;
}
