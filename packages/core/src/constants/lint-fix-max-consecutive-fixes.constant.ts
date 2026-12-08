/**
 * How many runs in a row `lint --watch --fix` may change the config before it stops fixing and
 * reports `LintFixNotConvergingException`.
 *
 * @remarks
 * Every patch is idempotent, so a fix run writes at most once and the run its write triggers writes
 * nothing. A patch that rewrote the text on every run would otherwise write, wake the watch and
 * write again for ever. The count restarts after the exception and after any run that changed
 * nothing.
 */
export const lintFixMaxConsecutiveFixes = 3;
