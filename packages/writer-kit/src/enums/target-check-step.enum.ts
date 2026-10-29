/**
 * The verification steps a target declares commands for, run in this order after its files are
 * written to the temporary directory.
 *
 * @remarks
 * Formatting is not a step here: it runs in-process through `IFormatter`, before anything is
 * written. These two steps shell out to the target language's own toolchain.
 */
export enum TargetCheckStep {
  lint = 'lint',
  test = 'test',
}
