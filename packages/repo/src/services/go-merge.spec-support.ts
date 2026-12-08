import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  executableSuffix,
  type IChildProcessOutcome,
  type IChildProcessRequest,
  type IProcessRunner,
  type IToolchain,
} from '@stainlex/writer-kit';

/**
 * The developer's Go, found from its GOROOT, as `IToolchain` resolves it in production. Go is
 * looked up only when resolved, so importing this module needs no Go installed.
 */
export class InstalledGoToolchain implements IToolchain {
  /** The `go` executable under the installed GOROOT, once resolved. */
  private goExecutable: string | null = null;

  resolve(): string {
    this.goExecutable ??= join(
      spawnSync('go', ['env', 'GOROOT'], { encoding: 'utf8' }).stdout.trim(),
      'bin',
      `go${executableSuffix}`,
    );
    return this.goExecutable;
  }
}

/**
 * Stands in for Go in a suite where no Go conflict can reach the Go merge: resolving the toolchain
 * or running a child fails the spec, proving the suite never runs Go and needs none installed.
 */
export class UnreachableGo implements IToolchain, IProcessRunner {
  resolve(): string {
    throw new Error('this suite has no Go conflict, so it must never resolve Go');
  }

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    throw new Error(`this suite has no Go conflict, so it must never run ${request.command}`);
  }
}

/** The Go variables a developer's environment settles, read from `go env`. */
const goVariableNames: readonly string[] = ['GOCACHE', 'GOMODCACHE', 'GOPATH'];

/**
 * Reads what a developer's environment gives a child that `go` needs: Go's cache directories (as
 * `go env` settles them) and a temporary directory.
 *
 * @returns the variables.
 */
function readUserEnvironment(): Readonly<Record<string, string>> {
  return {
    ...Object.fromEntries(
      spawnSync('go', ['env', ...goVariableNames], { encoding: 'utf8' })
        .stdout.split(/\r?\n/)
        .slice(0, goVariableNames.length)
        .map((value, index): [string, string] => [goVariableNames[index] ?? '', value]),
    ),
    TEMP: tmpdir(),
    TMP: tmpdir(),
    TMPDIR: tmpdir(),
  };
}

/**
 * Runs each request with `spawnSync` and records it. As core's unisolated `ChildProcessService`
 * does, the request's variables go over the user's environment, here {@link readUserEnvironment}'s
 * (read on the first run) plus `inherited`, which a spec sets to a hostile user's variables. Repo
 * cannot import core.
 */
export class InheritingProcessRunner implements IProcessRunner {
  readonly requests: IChildProcessRequest[] = [];
  /** Variables the user's environment adds, under the request's own. */
  inherited: Readonly<Record<string, string>> = {};
  /** What `go env GOVERSION` reports instead of running (empty: it fails), or `null` to run it. */
  reportedGoVersion: string | null = null;
  /** The user's Go variables, read on the first run that spawns a child. */
  private userEnvironment: Readonly<Record<string, string>> | null = null;

  run(request: IChildProcessRequest): Promise<IChildProcessOutcome> {
    this.requests.push(request);
    if (this.reportedGoVersion !== null && request.args.join(' ') === 'env GOVERSION') {
      const exitCode = this.reportedGoVersion === '' ? 1 : 0;
      return Promise.resolve(this.toOutcome(exitCode, `${this.reportedGoVersion}\n`, ''));
    }
    this.userEnvironment ??= readUserEnvironment();
    const child = spawnSync(request.command, request.args, {
      cwd: request.cwd,
      env: { ...this.userEnvironment, ...this.inherited, ...request.environment },
      input: request.stdin,
      encoding: 'utf8',
    });
    return Promise.resolve(this.toOutcome(child.status, child.stdout, child.stderr));
  }

  /**
   * Builds the outcome of a child that ran.
   *
   * @param exitCode - how it exited.
   * @param stdout - what it printed on stdout.
   * @param stderr - what it printed on stderr.
   * @returns the outcome.
   */
  private toOutcome(exitCode: number | null, stdout: string, stderr: string): IChildProcessOutcome {
    return {
      exitCode,
      signal: null,
      timedOut: false,
      spawnError: null,
      stdout,
      stderr,
      output: stdout + stderr,
      outputHead: stdout + stderr,
      outputChars: stdout.length + stderr.length,
      isOutputCut: false,
    };
  }
}

/**
 * Makes a stdlib-only Go module whose `widget/widget.go` on disk still holds a pick's conflict
 * markers, as a checkout does mid-pick, and whose `platform` package holds one file that builds on
 * every platform.
 *
 * @returns the module's directory.
 */
export function createConflictedModule(): string {
  const checkout = mkdtempSync(join(tmpdir(), 'stainlex-go-merge-spec-'));
  writeFileSync(join(checkout, 'go.mod'), 'module example.com/sdk\n\ngo 1.22\n');
  mkdirSync(join(checkout, 'widget'));
  writeFileSync(join(checkout, 'widget', 'widget.go'), '<<<<<<< ours\n=======\n>>>>>>> theirs\n');
  mkdirSync(join(checkout, 'platform'));
  writeFileSync(
    join(checkout, 'platform', 'doc.go'),
    '// Package widget builds anywhere.\npackage widget\n',
  );
  return checkout;
}
