import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import {
  executableSuffix,
  type IChildProcessOutcome,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  goCheckOutputLimitChars,
  goCheckTimeoutMs,
  goMergeEnvironment,
} from '../constants/go-merge-check.constant.js';
import type { IGoListPackage } from '../interfaces/i-go-list-package.js';

/** Where one package's object ends in a `go list -json` stream: a `}` alone at the line's start. */
const listedPackageEnd = /\n\}\r?\n?/;

/**
 * Runs the Go toolchain's commands for the Go merge (F37, M6 task 563): `go env`, `gofmt`,
 * `go list` and `go vet`, each through `IProcessRunner` with the pinned `goMergeEnvironment`.
 *
 * @remarks
 * `gofmt` is found beside the `go` `IToolchain` resolves, as task 322's check finds it. It runs
 * plain, never `-s`, which rewrites expressions. Every method reports a failed or cut run as a
 * failure (`null` or `false`), so the merge is a conflict; none throws but for a missing Go.
 */
export class GoCommandService {
  /**
   * @param toolchain - resolves the `go` executable.
   * @param runner - runs each command, the one spawn path.
   */
  constructor(
    private readonly toolchain: IToolchain,
    private readonly runner: IProcessRunner,
  ) {}

  /**
   * Reads the Go version that runs the checks.
   *
   * @param cwd - the directory to run in.
   * @returns `go env GOVERSION`'s output, for example `go1.27.3`; or `null` when it fails.
   * @throws ToolchainNotFoundException when Go is not installed.
   */
  async readVersion(cwd: string): Promise<string | null> {
    const outcome = await this.runGo(['env', 'GOVERSION'], cwd);
    return this.isSuccess(outcome) ? outcome.stdout.trim() : null;
  }

  /**
   * Formats Go source with `gofmt`.
   *
   * @param source - the source.
   * @returns gofmt's output; or `null` when gofmt does not parse it or does not finish.
   * @throws ToolchainNotFoundException when Go is not installed.
   */
  async format(source: string): Promise<string | null> {
    const outcome = await this.run(this.resolveGofmt(), [], tmpdir(), source);
    return this.isSuccess(outcome) ? outcome.stdout : null;
  }

  /**
   * Tells whether `gofmt` ships beside the resolved `go`, as every Go distribution ships it.
   *
   * @returns whether the file is there.
   * @throws ToolchainNotFoundException when Go is not installed.
   */
  hasGofmt(): boolean {
    return existsSync(this.resolveGofmt());
  }

  /**
   * Lists the files that build in some packages, read through a build overlay.
   *
   * @param checkout - the module's directory, where `go list` runs.
   * @param overlayPath - the overlay file.
   * @param packages - the packages, as `./`-relative patterns.
   * @returns the absolute path of every non-test and test file that builds for the pinned
   *   platform; or `null` when `go list` fails.
   * @throws ToolchainNotFoundException when Go is not installed.
   */
  async listBuiltFiles(
    checkout: string,
    overlayPath: string,
    packages: readonly string[],
  ): Promise<ReadonlySet<string> | null> {
    const outcome = await this.runGo(
      [
        'list',
        `-overlay=${overlayPath}`,
        '-json=Dir,GoFiles,TestGoFiles,XTestGoFiles',
        ...packages,
      ],
      checkout,
    );
    if (!this.isSuccess(outcome)) {
      return null;
    }
    // The `any` from `JSON.parse` is `go list`'s own output, in the shape `go help list` documents.
    const listed = outcome.stdout
      .split(listedPackageEnd)
      .filter((text) => text.trim() !== '')
      .map((text) => JSON.parse(`${text}\n}`) as IGoListPackage);
    return new Set(
      listed.flatMap((goPackage) =>
        [
          ...(goPackage.GoFiles ?? []),
          ...(goPackage.TestGoFiles ?? []),
          ...(goPackage.XTestGoFiles ?? []),
        ].map((name) => resolve(goPackage.Dir, name)),
      ),
    );
  }

  /**
   * Vets some packages, read through a build overlay.
   *
   * @param checkout - the module's directory, where `go vet` runs.
   * @param overlayPath - the overlay file.
   * @param packages - the packages, as `./`-relative patterns.
   * @returns whether vet ran to the end and reported nothing.
   * @throws ToolchainNotFoundException when Go is not installed.
   */
  async vet(checkout: string, overlayPath: string, packages: readonly string[]): Promise<boolean> {
    const outcome = await this.runGo(['vet', `-overlay=${overlayPath}`, ...packages], checkout);
    return this.isSuccess(outcome);
  }

  /**
   * Resolves `gofmt`, beside the `go` executable `IToolchain` resolves.
   *
   * @returns its absolute path.
   */
  private resolveGofmt(): string {
    const goExecutable = this.toolchain.resolve(ToolchainKind.go);
    return join(dirname(goExecutable), `gofmt${executableSuffix}`);
  }

  /**
   * Runs `go` with some arguments.
   *
   * @param args - the arguments.
   * @param cwd - the directory to run in.
   * @returns how it ended.
   */
  private runGo(args: readonly string[], cwd: string): Promise<IChildProcessOutcome> {
    return this.run(this.toolchain.resolve(ToolchainKind.go), args, cwd);
  }

  /**
   * Runs one toolchain program with the pinned environment.
   *
   * @param command - the executable.
   * @param args - its arguments.
   * @param cwd - the directory to run in.
   * @param stdin - its standard input, if it reads one.
   * @returns how it ended.
   */
  private run(
    command: string,
    args: readonly string[],
    cwd: string,
    stdin?: string,
  ): Promise<IChildProcessOutcome> {
    return this.runner.run({
      command,
      args,
      cwd,
      environment: goMergeEnvironment,
      timeoutMs: goCheckTimeoutMs,
      outputLimitChars: goCheckOutputLimitChars,
      isEnvironmentIsolated: false,
      ...(stdin === undefined ? {} : { stdin }),
    });
  }

  /**
   * Tells whether a run succeeded with all its output kept.
   *
   * @param outcome - how it ended.
   * @returns whether it exited `0` and its output was not cut.
   */
  private isSuccess(outcome: IChildProcessOutcome): boolean {
    return outcome.exitCode === 0 && !outcome.isOutputCut;
  }
}
