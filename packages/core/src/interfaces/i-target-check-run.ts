/**
 * What one target's checks run against and under which options, grouped so `runChecks` stays within
 * the parameter cap.
 */
export interface ITargetCheckRun {
  /** The target being checked. */
  target: string;
  /** Where the check commands run. */
  workingDirectory: string;
  /** The spec the mock server serves while the test step runs. */
  mockSpecPath: string;
  /** Whether the test step is skipped (`--skip-tests`); the lint step still runs. */
  isTestStepSkipped: boolean;
}
