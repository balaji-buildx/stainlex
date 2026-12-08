import type { ITargetOutputPath } from '@stainlex/config';

/**
 * Supplies the subject and body of each target's generated commit under `build --integrate`, once
 * the targets are built and before any is committed (the action's `merge` mode, F40, M6 task 590,
 * and its `build` mode, which computes them from the SDK-model diff, F38).
 */
export interface ICommitMessageSource {
  /**
   * Resolves the messages.
   *
   * @param targets - the targets built and about to be committed: enabled, not blocked and shipped,
   *   in the workspace's order, each with its clone's path, which is that target's own SDK
   *   repository.
   * @returns each target's message, by target; a target it leaves out gets the fixed text.
   * @throws DomainException for a deliberate failure, which stops the run before anything is
   *   committed.
   */
  resolveMessages(targets: readonly ITargetOutputPath[]): Promise<ReadonlyMap<string, string>>;
}
