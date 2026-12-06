/**
 * A module path and, when the file names one, its version, as `go mod edit -json` prints a `Module`
 * (`go help mod edit`, Go 1.27.3).
 */
export interface IGoModuleVersion {
  /** The module path. */
  Path: string;
  /** The version; absent when the file names none (a `replace` of every version, or a directory). */
  Version?: string;
}

/** One `require` line, as `go mod edit -json` prints a `Require` (`go help mod edit`). */
export interface IGoModuleRequirement {
  /** The module path. */
  Path: string;
  /** The required version. */
  Version: string;
  /** Whether the line is marked `// indirect`; absent when it is not. */
  Indirect?: boolean;
}

/** One `replace` line, as `go mod edit -json` prints a `Replace` (`go help mod edit`). */
export interface IGoModuleReplacement {
  /** The module, and optionally the version, replaced. */
  Old: IGoModuleVersion;
  /** What replaces it. */
  New: IGoModuleVersion;
}

/**
 * The parts of a `go.mod` the Go parity route reads, as `go mod edit -json` prints its `GoMod`
 * (`go help mod edit`); a list the file does not have is absent.
 */
export interface IGoModuleFile {
  /** The `require` lines. */
  Require?: IGoModuleRequirement[];
  /** The `replace` lines. */
  Replace?: IGoModuleReplacement[];
}
