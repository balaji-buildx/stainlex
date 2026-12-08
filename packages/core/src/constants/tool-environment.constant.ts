import type { IToolCommand } from '@stainlex/writer-kit';

/**
 * The variables a target's command declares (`IToolCommand.env`), as the environment record a child
 * process takes (M5 task 402).
 *
 * @param command - the check, README check, prepare or driver run command.
 * @returns one entry per variable, a later one winning over an earlier one of the same name; empty
 *   when the command declares none. Each runner sets it over the environment it otherwise gives the
 *   child, and under its own per-run variables.
 */
export function toToolEnvironment(command: IToolCommand): Record<string, string> {
  return Object.fromEntries((command.env ?? []).map(({ name, value }) => [name, value]));
}
