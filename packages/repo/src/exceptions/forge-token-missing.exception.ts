import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a forge call is made with no access token to authenticate it.
 *
 * @remarks
 * Exit `2` because it is invalid usage: the action input and `GITHUB_TOKEN` are both empty, which
 * the user fixes by supplying one. It is raised before any request leaves the machine.
 */
export class ForgeTokenMissingException extends DomainException {
  readonly code = 'forgeTokenMissing';

  readonly exitCode = 2;

  /**
   * @param forge - the forge that needs the token, such as `GitHub`.
   * @param environmentVariable - the variable that would have supplied it, such as `GITHUB_TOKEN`.
   */
  constructor(
    readonly forge: string,
    readonly environmentVariable: string,
  ) {
    super(
      `No ${forge} token was given: set the token input or the ${environmentVariable} variable.`,
      [],
    );
  }
}
