/**
 * Raised when `lint --fix` is about to apply a patch to a file that is not the run's config.
 *
 * @remarks
 * Deliberately not a `DomainException`: a patch is raised only on a diagnostic with a config
 * location, so this is a fault in stainlex, an internal fault the CLI reports with exit `3`. It is
 * the guard behind F4's rule (OM-4) that `--fix` never edits a spec file: nothing is written.
 */
export class LintFixTargetNotConfigException extends Error {
  /**
   * @param file - the file the patch targets, relative to the workspace root.
   */
  constructor(readonly file: string) {
    super(
      `lint --fix refused to patch ${file}: it is not the config file, and no spec file is edited`,
    );
    this.name = new.target.name;
  }
}
