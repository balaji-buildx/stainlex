import type { IMethodModel, ISdkModel } from '@stainlex/sdk-model';
import type { ITargetWarning } from '@stainlex/writer-kit';

import { testValueOmittedCode } from '../constants/test-value-omitted-code.constant.js';
import type { ITestOmittedValue } from '../interfaces/i-test-omitted-value.js';

/** The comment a test carries when `settings.disable_mock_tests` skips it (UNCONFIRMED wording). */
const mockTestsDisabledReason = 'mock server tests are disabled';

/** A JavaScript line terminator and the blanks around it, which a `//` comment cannot hold. */
const lineBreakPattern = /\s*[\n\r\u2028\u2029]\s*/g;

/**
 * Writes an endpoint test that is generated as skipped (F35), in the one form every skip shares: a
 * `// skipped: <reason>` comment above `test.skip`; decides which tests the config skips; and
 * describes what a value with no valid derivation skips or leaves out, as a warning.
 *
 * @remarks
 * One renderer, so a value with no valid derivation (T11, D4a), an operation no mock answers with
 * success (T16, T17), a stream's skip (M2b task 73) and a skip the config asks for (M2c task 121)
 * all write the same marker (task 121, amendment 2). The form is stainlex's own, UNCONFIRMED against
 * Stainless's `skip_test_reason` output.
 */
export class EndpointTestSkipService {
  /**
   * Decides whether the config skips a method's endpoint tests, and why.
   *
   * @param method - the method under test.
   * @param model - the SDK model, for its test settings.
   * @returns the method's own `skip_test_reason`; else, when `settings.disable_mock_tests` is set,
   *   the fixed reason that mock tests are disabled; else `null`, and the tests run.
   * @remarks
   * Every endpoint test calls the mock server, so `disable_mock_tests` skips them all; client-core
   * unit tests never reach this writer and are never skipped by it (TS-8). A method's own reason wins
   * because it is the more specific one (UNCONFIRMED). A skip the config asks for derives no test
   * value and raises no `Test/ValueOmitted`, which is for values with no valid derivation only.
   */
  resolveConfiguredReason(method: IMethodModel, model: ISdkModel): string | null {
    if (method.skipTestReason !== null) {
      return method.skipTestReason;
    }
    return model.testSettings.isMockTestDisabled ? mockTestsDisabledReason : null;
  }

  /**
   * Says why a value with no valid derivation skips a test.
   *
   * @param cause - the value that no optional holder could leave out.
   * @returns `<name> is <reason>`, the text the skip comment carries.
   */
  describeBlockingValue(cause: ITestOmittedValue): string {
    return `${cause.name} is ${cause.reason}`;
  }

  /**
   * Describes a value with no valid derivation, and what was done about it, as the stainlex-only
   * Warning `Test/ValueOmitted` (T11, D4).
   *
   * @param cause - the value.
   * @param consequence - what was done: the test is skipped, or an entry is left out of it.
   * @returns the warning, at the value's spec node.
   */
  toOmissionWarning(cause: ITestOmittedValue, consequence: string): ITargetWarning {
    const { name, reason, subject, specPointer } = cause;
    return {
      code: testValueOmittedCode,
      specPointer,
      description: `${subject ?? name}: ${consequence}, because ${name} is ${reason}`,
    };
  }

  /**
   * Writes one skipped test.
   *
   * @param title - the test's title.
   * @param reason - why it is skipped, as the comment above it reads. A reason the config wrote over
   *   several lines is joined onto one with single spaces, so the comment cannot end early and leave
   *   the rest as code.
   * @param body - the statements kept in the skipped test, so the SDK's compile still checks the
   *   call, or `null` for a test with no body.
   * @returns the test's text, the comment first.
   */
  writeSkippedTest(title: string, reason: string, body: readonly string[] | null): string {
    return [
      `// skipped: ${reason.trim().replace(lineBreakPattern, ' ')}`,
      body === null
        ? `test.skip('${title}', async () => {});`
        : [`test.skip('${title}', async () => {`, ...body, '});'].join('\n'),
    ].join('\n');
  }
}
