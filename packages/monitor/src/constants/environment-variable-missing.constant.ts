/** The diagnostic code raised for a check that uses an `{{env.NAME}}` that is not set. */
export const environmentVariableMissingCode = 'Monitor/EnvironmentVariableMissing';

/** Matches the message {@link buildEnvironmentVariableMissingMessage} writes; its one group is the variable name. */
const environmentVariableMissingPattern =
  /^Check "(?:.*)" uses \{\{env\.([^}]+)\}\}, which is not set; the check is skipped\.$/u;

/**
 * Writes the message of `Monitor/EnvironmentVariableMissing`: the one format pre-flight raises and
 * {@link parseEnvironmentVariableMissingName} reads back.
 *
 * @param checkName - the check's name.
 * @param variableName - the unset variable's name, without `{{env.` and `}}`.
 * @returns the diagnostic message.
 */
export function buildEnvironmentVariableMissingMessage(
  checkName: string,
  variableName: string,
): string {
  return `Check "${checkName}" uses {{env.${variableName}}}, which is not set; the check is skipped.`;
}

/**
 * Reads the variable name back from a message {@link buildEnvironmentVariableMissingMessage} wrote.
 *
 * @param message - a `Monitor/EnvironmentVariableMissing` message.
 * @returns the variable's name, or `undefined` when the message is not in that format.
 */
export function parseEnvironmentVariableMissingName(message: string): string | undefined {
  return environmentVariableMissingPattern.exec(message)?.[1];
}
