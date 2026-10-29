import type { TargetCheckStep } from '../enums/target-check-step.enum.js';

/**
 * One command that checks a target's generated output, declared by the target writer and executed
 * generically by the check runner.
 *
 * @remarks
 * The target declares the command rather than the runner knowing it, so the runner has no
 * per-language knowledge and adding a target stays "register one writer, change nothing else".
 */
export interface ITargetCheckCommand {
  /** Which verification step this command performs. */
  step: TargetCheckStep;
  /**
   * The executable, as a package bin specifier such as `typescript/bin/tsc`, resolved from
   * stainlex's own installation, never from above the output directory.
   */
  command: string;
  /** The arguments, passed as an array so no shell quoting is involved. */
  args: readonly string[];
}
