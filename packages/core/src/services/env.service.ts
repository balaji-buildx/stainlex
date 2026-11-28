import { isolatedEnvironmentKeys } from '../constants/isolated-environment-keys.constant.js';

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
   * Reads stainlex's own environment, for a front end whose inputs arrive there, such as the CI
   * action's `INPUT_*` variables (F40).
   *
   * @returns a copy of the process environment.
   * @remarks
   * A copy, like {@link resolveChildEnvironment}: what the caller does with it never changes the
   * process environment.
   */
  resolveProcessEnvironment(): NodeJS.ProcessEnv {
    return { ...process.env };
  }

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

  /**
   * Builds the environment for an isolated child process, such as a conformance driver (D70 layer
   * 4).
   *
   * @param variables - the child's own variables, which win over a kept one of the same name.
   * @returns only {@link isolatedEnvironmentKeys} from stainlex's own environment, under the
   *   spelling it has there (Windows writes `Path`), plus `variables`.
   * @remarks
   * The keys are matched case-insensitively, because Windows treats `Path` and `PATH` as one
   * variable; a kept key that `variables` sets under any spelling is dropped, so the child gets one. Nothing else of stainlex's environment reaches the child, so a proxy or a
   * `NODE_OPTIONS` hook set for stainlex cannot change what a scenario observes.
   */
  resolveIsolatedEnvironment(variables: Readonly<Record<string, string>>): NodeJS.ProcessEnv {
    const requestKeys = Object.keys(variables).map((key) => key.toUpperCase());
    const keptEntries = Object.entries(process.env).filter(([key]) => {
      const upperCaseKey = key.toUpperCase();
      return isolatedEnvironmentKeys.includes(upperCaseKey) && !requestKeys.includes(upperCaseKey);
    });
    return { ...Object.fromEntries(keptEntries), ...variables };
  }

  /**
   * Sets one variable of stainlex's own environment, so every later read sees it.
   *
   * @param name - the variable.
   * @param value - its value.
   * @remarks
   * The one write to the process environment, and only for a value stainlex resolved for itself
   * before anything reads it: the CI action names the check toolchain it installed
   * (`STAINLEX_TOOLCHAIN_NODE_MODULES`, M6 task 596) before any check runs. Children built by the
   * methods above inherit it like any other variable.
   */
  assignProcessVariable(name: string, value: string): void {
    process.env[name] = value;
  }
}
