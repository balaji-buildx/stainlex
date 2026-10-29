/**
 * One named base URL, from `environments` (F10).
 */
export interface IEnvironmentModel {
  /** The environment name from the config, for example `production`. */
  name: string;
  /** The base URL every request in this environment is sent to. */
  baseUrl: string;
}
