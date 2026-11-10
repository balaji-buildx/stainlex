import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

import { type IToolchain, ToolchainKind } from '../../packages/writer-kit/src/index.js';

/** Windows finds a program by its `.exe`; the suffix is part of the file name. */
const executableSuffix = process.platform === 'win32' ? '.exe' : '';

/**
 * Lists the Go files under a written tree that the pinned `gofmt -s -l` would change.
 *
 * @remarks
 * Test support only: the Go target's specs and e2e call it, and the generator never does at build
 * time (D103 item 3). `gofmt` is not a toolchain kind of its own: it ships beside the `go`
 * executable, so it is found next to the path `IToolchain` resolves for kind `go`. A missing Go is
 * `Toolchain/NotFound` from the toolchain, which fails the caller (toolchains are required, D103
 * item 10).
 *
 * @param toolchain - resolves the `go` executable.
 * @param root - the directory holding the written tree.
 * @returns the POSIX paths, relative to `root` and sorted, of the files gofmt would change; empty
 *   when the tree is canonical.
 * @throws ToolchainNotFoundException when Go is not installed.
 * @throws Error when gofmt exits non-zero, for example on a file that does not parse.
 */
export function listUnformattedGoFiles(toolchain: IToolchain, root: string): readonly string[] {
  const gofmt = join(dirname(toolchain.resolve(ToolchainKind.go)), `gofmt${executableSuffix}`);
  const output = execFileSync(gofmt, ['-s', '-l', '.'], { cwd: root, encoding: 'utf8' });
  return output
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => line.replaceAll('\\', '/'))
    .sort();
}
