import type { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';

/**
 * What the Go merge made of the Go files one cherry-pick left in conflict (F37, M6 task 563), all
 * or none.
 */
export interface IGoMergeOutcome {
  /** `resolved` when every file merged, formatted and vetted; otherwise the first file's failure. */
  readonly verdict: AstMergeVerdict;
  /** Each file's merged, gofmt-formatted text by path, when resolved; otherwise `null`. */
  readonly merged: ReadonlyMap<string, string> | null;
}
