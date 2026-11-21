/** Option-package functions that take one Go name, which Go cannot declare twice. */
export interface IGoClientFunctionCollision {
  /** What the clash is, for example `client functions environment a and option b, both written as WithX`. */
  description: string;
  /** The config key that makes it: `environments` when only environments clash, else `client_settings.opts`. */
  configKeyPath: string;
}
