/**
 * The only reader of the process environment in stainlex (conventions §3).
 *
 * @remarks
 * Stainlex declares no environment variables of its own in M0, so there is no `env.schema.ts` yet.
 * What it does need is to start child processes, such as a target's test command, with the
 * environment it was started with plus a few variables of its own, and that read belongs here and
 * nowhere else.
 */
export class EnvService {
  /**
   * Builds the environment for a child process.
   *
   * @param variables - variables to set for the child, overriding inherited ones of the same name.
   * @returns stainlex's own environment with `variables` applied on top.
   * @remarks
   * A new object every call: the process environment itself is never modified, so one child's
   * variables cannot leak into the next child or into stainlex.
   */
  resolveChildEnvironment(variables: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
    return { ...process.env, ...variables };
  }
}
