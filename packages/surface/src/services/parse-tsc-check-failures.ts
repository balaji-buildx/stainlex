import type { IBaselineTestFailure } from '../interfaces/i-baseline-test-failure.js';

/** One `tsc --pretty false` error line: file, position, TypeScript code and message. */
const tscErrorPattern = /^(.+?)\(\d+,\d+\): error (TS\d+): (.*)$/;

/**
 * Where the symbol a TypeScript error names sits in its message, by error code. The quoted text that
 * comes first is not always the symbol (`Module '"./index"' has no exported member 'Missing'`), so
 * each code says which quotation it is. A code absent here names no SDK symbol.
 */
const symbolPatternByCode: ReadonlyMap<string, RegExp> = new Map([
  ['TS2304', /^Cannot find name '([^']+)'/],
  ['TS2305', /has no exported member '([^']+)'/],
  ['TS2339', /^Property '([^']+)' does not exist/],
  ['TS2353', /and '([^']+)' does not exist in type/],
  ['TS2551', /^Property '([^']+)' does not exist/],
  ['TS2724', /has no exported member named '([^']+)'/],
]);

/**
 * Reads one output line as a failure.
 *
 * @param line - one line of `tsc` output.
 * @returns the failure, or `null` when the line is not an error that names a file.
 */
function parseLine(line: string): IBaselineTestFailure | null {
  const [, file, code, message] = tscErrorPattern.exec(line) ?? [];
  if (file === undefined || code === undefined || message === undefined) {
    return null;
  }
  return {
    testFile: file.replaceAll('\\', '/'),
    symbol: symbolPatternByCode.get(code)?.exec(message)?.[1] ?? null,
    message: `${code}: ${message}`,
  };
}

/**
 * Reads `tsc --pretty false` output into the errors that name a file.
 *
 * @remarks
 * An error with no file (a config error such as `TS18003`) is left out: it is not a test's failure.
 * Paths are as `tsc` printed them, relative to its working directory, with forward slashes.
 *
 * @param output - what `tsc` printed.
 * @returns one failure per error line, in the order printed.
 */
export function parseTscCheckFailures(output: string): IBaselineTestFailure[] {
  return output
    .split(/\r?\n/)
    .map(parseLine)
    .filter((failure) => failure !== null);
}
