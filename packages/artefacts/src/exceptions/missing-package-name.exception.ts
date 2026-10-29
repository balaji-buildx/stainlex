import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a target's package files are asked for and the config names no package for it.
 *
 * @remarks
 * Exit `1`: the config can be fixed. A `skip: true` target needs no `package_name`, but artefacts
 * are built only for enabled, shipped targets (ruling G4), so reaching this means an enabled target
 * has none, which the schema should already have refused. It is checked here too because the type
 * leaves `package_name` optional and an SDK with no name cannot be written.
 */
export class MissingPackageNameException extends DomainException {
  readonly code = 'missingPackageName';

  readonly exitCode = 1;

  /**
   * @param target - the target with no package name, for example `typescript`.
   */
  constructor(readonly target: string) {
    super(`The ${target} target has no package_name: set targets.${target}.package_name.`);
  }
}
