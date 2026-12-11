/** Every source a `{{name}}` or `{{env.NAME}}` can read, in one step of a run. */
export interface IVariableScope {
  /** Built-in variables such as `baseUrl`; the lowest precedence. */
  builtIns: Readonly<Record<string, string>>;
  /** The environment's `variables`. */
  environmentVariables: Readonly<Record<string, string>>;
  /** The check's `variables`. */
  checkVariables: Readonly<Record<string, string>>;
  /** Values extracted by earlier steps; the highest precedence. */
  extracted: Readonly<Record<string, string>>;
  /** The environment core passes in; only `{{env.NAME}}` reads it. */
  environment: Readonly<Record<string, string>>;
}
