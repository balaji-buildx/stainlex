import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `stainlex adopt --push` finds no remote to push to: the repository being adopted has
 * no `origin`.
 *
 * @remarks
 * Exit `2`, invalid usage (F42). The scratch clone has no remote of its own (M7 design §3.3,
 * decision 2), so `--push` publishes to the configured `url` of the adopted repository's `origin`,
 * the remote name `build --integrate --push` publishes to (stainlex's own choice, UNCONFIRMED). Nothing is
 * pushed and no PR is opened.
 */
export class AdoptionPushRemoteMissingException extends DomainException {
  readonly code = 'adoptionPushRemoteMissing';

  readonly exitCode = 2;

  /**
   * @param sourcePath - the repository being adopted, as given.
   * @param remote - the remote looked for, `origin`.
   */
  constructor(
    readonly sourcePath: string,
    readonly remote: string,
  ) {
    super(
      `Cannot push the adoption: ${sourcePath} has no '${remote}' remote to push to. Nothing was pushed. Add the SDK repository as '${remote}' (git remote add ${remote} <url>) and run adopt --push again.`,
    );
  }
}
