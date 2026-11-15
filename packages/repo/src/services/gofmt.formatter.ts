import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import {
  FormatterFailedException,
  type IFormatter,
  type IOutputFile,
  type IProcessRunner,
  type IToolchain,
  ToolchainKind,
} from '@stainlex/writer-kit';

import {
  goCheckEnvironment,
  goCheckOutputLimitChars,
  goCheckTimeoutMs,
  goExecutableSuffix,
} from '../constants/go-merge-check.constant.js';

/**
 * Formats Go source with the user's own `gofmt`, found beside the `go` executable `IToolchain`
 * resolves (as task 322's check finds it), so a merged file's unioned imports are sorted and its
 * layout is canonical (F37, M6 task 563).
 *
 * @remarks
 * - Plain `gofmt`, never `-s`: `-s` rewrites expressions, and the file holds custom code (P5).
 * - The source goes in on stdin and the formatted file comes back on stdout, so nothing is written.
 * - The Go writer needs no formatter: it emits gofmt-canonical source (D103 item 3). This adapter
 *   formats only what the AST merge spliced.
 */
export class GofmtFormatter implements IFormatter {
  /**
   * @param toolchain - resolves the `go` executable, beside which `gofmt` ships.
   * @param runner - runs `gofmt`, the one spawn path.
   */
  constructor(
    private readonly toolchain: IToolchain,
    private readonly runner: IProcessRunner,
  ) {}

  /**
   * Formats one Go file.
   *
   * @param file - the file to format.
   * @returns the same path with gofmt's output.
   * @throws ToolchainNotFoundException when Go is not installed.
   * @throws FormatterFailedException when `gofmt` does not parse the file, or does not run to the
   *   end.
   */
  async format(file: IOutputFile): Promise<IOutputFile> {
    const gofmt = join(
      dirname(this.toolchain.resolve(ToolchainKind.go)),
      `gofmt${goExecutableSuffix}`,
    );
    const outcome = await this.runner.run({
      command: gofmt,
      args: [],
      cwd: tmpdir(),
      environment: goCheckEnvironment,
      timeoutMs: goCheckTimeoutMs,
      outputLimitChars: goCheckOutputLimitChars,
      isEnvironmentIsolated: false,
      stdin: file.content,
    });
    if (outcome.exitCode !== 0 || outcome.isOutputCut) {
      const stderr = outcome.stderr.trim();
      const reason = outcome.spawnError ?? (stderr === '' ? 'gofmt did not finish' : stderr);
      throw new FormatterFailedException(file.path, reason);
    }
    return { path: file.path, content: outcome.stdout };
  }
}
