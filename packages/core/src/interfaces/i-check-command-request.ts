import type { TargetCheckStep } from '@stainlex/writer-kit';

/**
 * One check step to run against one target's generated output.
 */
export interface ICheckCommandRequest {
  /** The target name, for example `typescript`. */
  target: string;
  /** The step to run. */
  step: TargetCheckStep;
  /**
   * The directory the command runs in: the target's check-only config directory, which points the
   * command at the generated files, or the generated files themselves for a target with none.
   */
  workingDirectory: string;
  /**
   * Variables the command needs on top of stainlex's own environment, for example
   * `TEST_API_BASE_URL` for a test step that runs against the mock server. Empty when none.
   */
  environment: Readonly<Record<string, string>>;
}
