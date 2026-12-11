import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when a JSONPath uses more than the supported subset: `$`, `.name`, `['name']`, `[n]` and `[-n]`
 * (appendix A.4).
 *
 * @remarks
 * Exit `1`, a finding about the user's check file. The loader turns it into `Monitor/JsonPathUnsupported`
 * at the path's key.
 */
export class JsonPathUnsupportedException extends DomainException {
  readonly code = 'Monitor/JsonPathUnsupported';

  readonly exitCode = 1;

  /**
   * @param jsonPath - the path as written.
   * @param reason - what in it is outside the subset.
   */
  constructor(
    readonly jsonPath: string,
    reason: string,
  ) {
    super(
      `The JSONPath ${jsonPath} is not supported: ${reason}. Use $, .name, ['name'], [n] or [-n].`,
    );
  }
}
