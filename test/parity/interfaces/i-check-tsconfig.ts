/**
 * The part of a `tsconfig.json` the TypeScript parity writer check reads and extends: its path
 * mappings (TypeScript's `compilerOptions.paths`).
 */
export interface ICheckTsconfig {
  /** The compiler options; absent in a config that sets none. */
  compilerOptions?: ICheckCompilerOptions;
}

/** The compiler options the writer check reads: the path mappings, each pattern to its targets. */
export interface ICheckCompilerOptions {
  /** Each module pattern and the paths it resolves to; absent when the config maps none. */
  paths?: Record<string, string[]>;
}
