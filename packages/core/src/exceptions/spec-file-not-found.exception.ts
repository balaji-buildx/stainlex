import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when discovery finds no OpenAPI spec: no `--spec`, no `openapi_spec` in a workspace file,
 * and no `openapi.yml` or `openapi.json` in the current directory.
 *
 * @remarks
 * Exit `2`, invalid usage, the same as `ConfigFileNotFoundException`: stainlex was run in a place
 * with no spec, and with no spec there is nothing to build. A spec path that is named but missing is
 * a different case, reported by the spec loader as a Fatal `OpenAPISpecFatalError`.
 */
export class SpecFileNotFoundException extends DomainException {
  readonly code = 'specFileNotFound';

  readonly exitCode = 2;

  /**
   * @param searched - the directory searched without a match.
   */
  constructor(readonly searched: string) {
    super(
      `No OpenAPI spec found from ${searched}. Name one with --spec, set openapi_spec in .stainless/workspace.json, or add openapi.yml or openapi.json.`,
      [searched],
    );
  }
}
