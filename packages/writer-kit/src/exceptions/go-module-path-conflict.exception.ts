import { DomainException } from '@stainlex/diagnostics';

/**
 * Raised when `targets.go.module_path` and `targets.go.options.go_module_path_override` are both
 * set to different values (F23 acceptance 5).
 *
 * @remarks
 * Exit `1`: the two keys come from the user's config, so the user can act on it. It is reported as
 * the diagnostic `Go/ModulePathConflict` (`diagnosticCode`), a stainlex-only Error that Stainless
 * has no counterpart of (F4).
 */
export class GoModulePathConflictException extends DomainException {
  readonly code = 'goModulePathConflict';

  readonly exitCode = 1;

  /** The catalogue code this failure is reported as. */
  readonly diagnosticCode = 'Go/ModulePathConflict';

  /**
   * @param modulePath - the value of `targets.go.module_path`.
   * @param modulePathOverride - the value of `targets.go.options.go_module_path_override`.
   */
  constructor(
    readonly modulePath: string,
    readonly modulePathOverride: string,
  ) {
    super(
      `targets.go.module_path ('${modulePath}') and targets.go.options.go_module_path_override ('${modulePathOverride}') are both set and differ. Set one of them, or give both the same value.`,
    );
  }
}
