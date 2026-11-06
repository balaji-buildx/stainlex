import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when there is no config file to read: the named one does not exist or cannot be read (a
 * directory, no permission), or discovery found none.
 *
 * @remarks
 * Exit `2`, invalid usage: stainlex was pointed at, or run in, a place with no config. No catalogued
 * diagnostic covers a missing config yet, and with no config there is nothing to carry on with.
 */
export class ConfigFileNotFoundException extends DomainException {
  readonly code = 'configFileNotFound';

  readonly exitCode = 2;

  /**
   * @param searched - the file that does not exist, or the directory searched without a match.
   * @param reason - why the file at `searched` cannot be read, or `null` when there is none.
   */
  constructor(
    readonly searched: string,
    reason: string | null = null,
  ) {
    const readFailure = reason === null ? '' : ` that can be read (${reason})`;
    super(
      `No stainless config file${readFailure} at ${searched}. Name one with --config, or add stainless.yml, stainlex.yml or *.stainless.yml.`,
      [searched],
    );
  }
}
