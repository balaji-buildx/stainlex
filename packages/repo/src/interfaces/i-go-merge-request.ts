import type { IAstMergeRequest } from './i-ast-merge-request.js';

/**
 * The Go files one cherry-pick left in conflict, merged together (F37, M6 task 563): they are
 * vetted as one, because a file's imports and its package's other files decide whether it compiles.
 */
export interface IGoMergeRequest {
  /**
   * The absolute path of the checkout the pick runs in, holding the module's `go.mod`. Nothing is
   * written to it: the merged files reach `go vet` through a build overlay.
   */
  readonly checkout: string;
  /** Each conflicted `.go` file, with a path relative to `checkout`, in its three versions. */
  readonly files: readonly IAstMergeRequest[];
}
