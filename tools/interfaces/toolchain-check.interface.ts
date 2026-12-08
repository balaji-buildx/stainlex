import type { ToolchainKind } from '@stainlex/writer-kit';

/**
 * What the toolchain checks (`tools/check-toolchains.mjs`, `tools/check-matrix.mjs`) ask of the
 * machine. The tools pass the real probes; their specs pass fakes, so a spec never depends on which
 * Pythons or Gos happen to be installed.
 */
export interface IToolchainProbes {
  /**
   * Resolves a toolchain's executable, as `IToolchain.resolve` does.
   *
   * @throws ToolchainNotFoundException when it is neither named by its variable nor on `PATH`.
   */
  resolve(kind: ToolchainKind): string;
  /**
   * Asks uv for an installed Python of one version, offline and never downloading one.
   *
   * @returns its executable, or `null` when uv finds none.
   */
  findPython(uvExecutable: string, version: string): string | null;
  /**
   * Reads the version of a `go` executable.
   *
   * @returns its `GOVERSION`, such as `go1.27.3`.
   */
  readGoVersion(goExecutable: string): string;
  /**
   * Says whether the offline Go module cache holds the `golang.org/toolchain` module of a Go
   * version, which `GOTOOLCHAIN=go<version>` would switch to without the network.
   */
  hasSeededGoToolchain(version: string): boolean;
}

/** One cell of `pnpm check:matrix`. */
export interface IMatrixLeg {
  /** The cell as the summary names it, such as `Python 3.9 × Pydantic v1`. */
  readonly name: string;
  /** The toolchain whose version the cell pins. */
  readonly toolchain: ToolchainKind.python | ToolchainKind.go;
  /** The pinned version, such as `3.9` or `1.22.12`. */
  readonly version: string;
  /** The end-to-end spec the cell runs, relative to the repository root. */
  readonly specPath: string;
  /** The `STAINLEX_MATRIX_*` variables the spec reads the cell from. */
  readonly environment: Readonly<Record<string, string>>;
  /** Why the cell is not run; empty when it is. */
  readonly skipReason: string;
}

/** How one cell of `pnpm check:matrix` ended. */
export interface IMatrixOutcome {
  /** The cell's name. */
  readonly name: string;
  /** `pass`, `fail`, or `skip` for a cell that is not run. */
  readonly status: 'pass' | 'fail' | 'skip';
  /** The `Toolchain/NotFound` line or the skip reason; empty when the spec ran. */
  readonly detail: string;
}

/** One toolchain looked up by the checks: its executable, or why it is missing. */
export interface IResolvedToolchain {
  /** The absolute path of the executable; `null` when it is missing. */
  readonly executable: string | null;
  /** The `Toolchain/NotFound` line that reports it missing; `null` when it was found. */
  readonly problem: string | null;
}
