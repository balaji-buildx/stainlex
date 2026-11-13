/**
 * One environment variable an external command is run with (M5 task 402; unconfirmed name).
 *
 * @remarks
 * Set over the environment the runner would otherwise give the command, and under the variables the
 * runner sets for that one run (a scenario's `client.env`, a check step's own), so a toolchain
 * variable such as `GOFLAGS` or `UV_PYTHON_INSTALL_DIR` reaches the command without the caller
 * knowing it. A path in `value` is absolute: a prepare command runs in the fixture root.
 */
export interface IToolEnvironmentVariable {
  /** The variable's name, such as `GOFLAGS`. */
  name: string;
  /** Its value. */
  value: string;
}
