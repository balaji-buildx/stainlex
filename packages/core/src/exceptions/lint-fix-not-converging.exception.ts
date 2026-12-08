/**
 * Raised by `lint --watch --fix` when the config changed on every one of the last
 * `lintFixMaxConsecutiveFixes` runs, so a patch is not settling.
 *
 * @remarks
 * Deliberately not a `DomainException`: every shipped patch is idempotent, so this can only be a
 * fault in a patch, an internal fault. The run that raises it writes nothing, so the watch goes quiet
 * instead of looping; the next change to a watched file fixes again.
 */
export class LintFixNotConvergingException extends Error {
  /**
   * @param file - a config file the patches keep changing, relative to the workspace root.
   * @param runCount - how many runs in a row changed it.
   */
  constructor(
    readonly file: string,
    readonly runCount: number,
  ) {
    super(
      `lint --fix changed ${file} on ${runCount} runs in a row and stopped: a patch is not settling`,
    );
    this.name = new.target.name;
  }
}
