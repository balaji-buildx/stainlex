import type { IDriverCompilerOptions } from './i-driver-compiler-options.js';

/**
 * The conformance driver's `conformance/tsconfig.json`: the SDK's tsconfig, extended to compile the
 * driver template beside the SDK's sources.
 */
export interface IDriverTsconfig {
  /** The SDK's own tsconfig, relative to `conformance/`: `../sdk/tsconfig.json`. */
  extends: string;
  /** The options set over the SDK's. */
  compilerOptions: IDriverCompilerOptions;
  /** The driver's and the SDK's sources, relative to `conformance/`. */
  include: readonly string[];
}
