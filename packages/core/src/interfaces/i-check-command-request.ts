import type { TargetCheckStep } from '@stainlex/writer-kit';

/**
 * One check step to run against one target's generated output.
 */
export interface ICheckCommandRequest {
  /** The target name, for example `typescript`. */
  target: string;
  /** The step to run. */
  step: TargetCheckStep;
  /** The directory holding the target's generated files; the command runs there. */
  outputPath: string;
  /**
   * Variables the command needs on top of stainlex's own environment, for example
   * `TEST_API_BASE_URL` for a test step that runs against the mock server. Empty when none.
   */
  environment: Readonly<Record<string, string>>;
}
