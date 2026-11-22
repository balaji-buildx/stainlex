import type { IIntegratedTreeCheckOutcome } from '../interfaces/i-integrated-tree-check-outcome.js';
import type { IIntegratedTreeCheckRequest } from '../interfaces/i-integrated-tree-check-request.js';

/**
 * A target's type check over a tree the merge chain made (F37 post-merge vetting, M6b task 570-V):
 * `tsc --noEmit` for TypeScript, pyright (else mypy) for Python, `go vet` for Go. Core implements
 * it with the build's check runner, so the repo package never spawns a toolchain of its own.
 */
export interface IIntegratedTreeCheck {
  /**
   * Type-checks one tree. The tree is only read.
   *
   * @param request - the target and the directory holding the tree.
   * @returns whether the check passed, the command it ran and an excerpt of what it printed.
   * @throws DomainException when the check cannot run at all (its toolchain is missing, or it ran
   *   past its time limit): a review cannot fix that, so the run fails with nothing pushed.
   */
  check(request: IIntegratedTreeCheckRequest): Promise<IIntegratedTreeCheckOutcome>;
}
