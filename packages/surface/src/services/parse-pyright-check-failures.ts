import { BaselineCheckOutputUnreadableException } from '../exceptions/baseline-check-output-unreadable.exception.js';
import type { IBaselineTestFailure } from '../interfaces/i-baseline-test-failure.js';
import type { IPyrightDiagnostic, IPyrightReport } from '../interfaces/i-pyright-report.js';

/** The rules whose message opens with the quoted name of the symbol that is wrong. */
const symbolNamingRules: readonly string[] = [
  'reportAttributeAccessIssue',
  'reportUndefinedVariable',
  'reportCallIssue',
];

/** The first quoted name in a message: `Cannot access attribute "create" for class "Messages"`. */
const firstQuotedName = /"([^"]+)"/;

/**
 * Reads the symbol a pyright diagnostic names. A call issue names one only for an unknown keyword
 * (`No parameter named "x"`); its other messages quote types, not symbols.
 *
 * @param diagnostic - the diagnostic.
 * @param message - its message.
 * @returns the symbol, or `null`.
 */
function readSymbol(diagnostic: IPyrightDiagnostic, message: string): string | null {
  const isNaming =
    diagnostic.rule !== undefined &&
    symbolNamingRules.includes(diagnostic.rule) &&
    (diagnostic.rule !== 'reportCallIssue' || message.startsWith('No parameter named'));
  return isNaming ? (firstQuotedName.exec(message)?.[1] ?? null) : null;
}

/**
 * Cuts the JSON report out of a command's output, which may hold a notice before or after it.
 *
 * @param output - what `pyright --outputjson` printed.
 * @returns the parsed report.
 * @throws BaselineCheckOutputUnreadableException when the output holds no JSON object.
 */
function parseReport(output: string): IPyrightReport {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  let parsed: unknown;
  try {
    parsed = JSON.parse(output.slice(start, end + 1));
  } catch {
    throw new BaselineCheckOutputUnreadableException('pyright', 'it is not a JSON report');
  }
  if (typeof parsed !== 'object' || parsed === null) {
    throw new BaselineCheckOutputUnreadableException('pyright', 'it is not a JSON object');
  }
  // Every field of the report is optional, so any object is one; each field is checked at use.
  const report: IPyrightReport = parsed;
  return report;
}

/**
 * Reads `pyright --outputjson` output into the errors that name a file.
 *
 * @remarks
 * Warnings and information are left out. A path is as pyright printed it, absolute, with forward
 * slashes; the caller makes it relative to the directory pyright ran in. A multi-line message keeps
 * only its first line.
 *
 * @param output - what `pyright --outputjson` printed.
 * @returns one failure per error diagnostic, in the order printed.
 * @throws BaselineCheckOutputUnreadableException when the output is not a pyright report.
 */
export function parsePyrightCheckFailures(output: string): IBaselineTestFailure[] {
  const diagnostics = parseReport(output).generalDiagnostics;
  if (!Array.isArray(diagnostics)) {
    throw new BaselineCheckOutputUnreadableException('pyright', 'it has no generalDiagnostics');
  }
  return diagnostics.flatMap((diagnostic: IPyrightDiagnostic) => {
    if (
      diagnostic.severity !== 'error' ||
      typeof diagnostic.file !== 'string' ||
      typeof diagnostic.message !== 'string'
    ) {
      return [];
    }
    const message = diagnostic.message.split('\n')[0] ?? diagnostic.message;
    return [
      {
        testFile: diagnostic.file.replaceAll('\\', '/'),
        symbol: readSymbol(diagnostic, message),
        message,
      },
    ];
  });
}
