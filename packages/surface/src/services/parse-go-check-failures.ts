import type { IBaselineTestFailure } from '../interfaces/i-baseline-test-failure.js';

/**
 * One compiler or vet line: an optional `vet:` or `vet.exe:` prefix, a path (`./x_test.go` or
 * `.\x_test.go`), line, optional column and the message. `# package` headers and `FAIL` lines do not
 * match.
 */
const goErrorPattern = /^(?:vet(?:\.exe)?: )?(?:\.[\\/])?(\S+?\.go):\d+(?::\d+)?: (.*)$/;

/**
 * Where the symbol a Go error names sits in its message. A selector (`client.Messages.Create`) names
 * the member after its last dot, which {@link lastSegment} takes.
 */
const symbolPatterns: readonly RegExp[] = [
  /^undefined: (\S+)$/,
  /^(\S+) undefined \(/,
  /^unknown field (\S+) in struct literal/,
  /^(?:not enough|too many) arguments in call to (\S+)/,
];

/**
 * Takes the last dot-separated segment of a selector.
 *
 * @param selector - for example `client.Messages.Create`.
 * @returns for example `Create`.
 */
function lastSegment(selector: string): string {
  return selector.slice(selector.lastIndexOf('.') + 1);
}

/**
 * Reads the output of `go vet ./...` and `go test -run '^$' ./...` into the errors that name a file.
 *
 * @remarks
 * Paths lose their leading `./` and use forward slashes. Both commands may report one error, so a
 * caller reading both outputs removes repeats.
 *
 * @param output - what the command printed.
 * @returns one failure per error line, in the order printed.
 */
export function parseGoCheckFailures(output: string): IBaselineTestFailure[] {
  const failures: IBaselineTestFailure[] = [];
  for (const line of output.split(/\r?\n/)) {
    const match = goErrorPattern.exec(line);
    if (match?.[1] === undefined || match[2] === undefined) {
      continue;
    }
    const message = match[2];
    const named = symbolPatterns.map((pattern) => pattern.exec(message)?.[1]).find(Boolean);
    failures.push({
      testFile: match[1].replaceAll('\\', '/'),
      symbol: named === undefined ? null : lastSegment(named),
      message,
    });
  }
  return failures;
}
