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
  /** The executable, resolved on the `PATH` of the output directory's toolchain. */
  command: string;
  /** The arguments, passed as an array so no shell quoting is involved. */
  args: readonly string[];
}
