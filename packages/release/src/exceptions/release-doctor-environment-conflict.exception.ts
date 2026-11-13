import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when the registries a target publishes to with a token name different GitHub environments,
 * so one release doctor job cannot see all their secrets (F39, M6 task 582).
 *
 * @remarks
 * Exit `2`, invalid usage: the environments come from `release_environment` in the config the user
 * supplied, per registry or from `codeflow`. Nothing is written for the target. Refusing, rather than
 * writing a doctor per environment, is stainlex's own choice, UNCONFIRMED: no pinned Stainless SDK
 * publishes to two registries.
 */
export class ReleaseDoctorEnvironmentConflictException extends DomainException {
  readonly code = 'releaseDoctorEnvironmentConflict';

  readonly exitCode = 2;

  /**
   * @param environments - the distinct environments, in the order the checks were listed; `null` is
   *   a registry that names none.
   */
  constructor(readonly environments: ReadonlyArray<string | null>) {
    super(
      `The release doctor runs in one environment, but the token registries name ${environments
        .map((environment) => (environment === null ? 'none' : `'${environment}'`))
        .join(
          ' and ',
        )}. Give every token registry the same release_environment, or set codeflow.release_environment alone.`,
    );
  }
}
