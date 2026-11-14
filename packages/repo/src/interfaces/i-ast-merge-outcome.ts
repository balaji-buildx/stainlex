import type { AstMergeVerdict } from '../enums/ast-merge-verdict.enum.js';

/**
 * What the AST merge made of one conflicted file (F37).
 */
export interface IAstMergeOutcome {
  /** How the merge ended. */
  readonly verdict: AstMergeVerdict;
  /** The merged text when the verdict is `resolved`; otherwise `null`. */
  readonly merged: string | null;
}
