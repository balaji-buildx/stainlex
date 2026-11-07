import type { ITestOmittedValue } from '../interfaces/i-test-omitted-value.js';

/**
 * Writes an endpoint test that is generated as skipped (F35), in the one form every skip shares: a
 * `// skipped: <reason>` comment above `test.skip`.
 *
 * @remarks
 * One renderer, so a value with no valid derivation (T11, D4a), an operation no mock answers with
 * success (T16, T17) and a stream's skip (M2b task 73) all write the same marker (M2c task 121,
 * amendment 2). The form is stainlex's own, UNCONFIRMED against Stainless's `skip_test_reason`
 * output.
 */
export class EndpointTestSkipService {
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
   * Writes one skipped test.
   *
   * @param title - the test's title.
   * @param reason - why it is skipped, as the comment above it reads.
   * @param body - the statements kept in the skipped test, so the SDK's compile still checks the
   *   call, or `null` for a test with no body.
   * @returns the test's text, the comment first.
   */
  writeSkippedTest(title: string, reason: string, body: readonly string[] | null): string {
    return [
      `// skipped: ${reason}`,
      body === null
        ? `test.skip('${title}', async () => {});`
        : [`test.skip('${title}', async () => {`, ...body, '});'].join('\n'),
    ].join('\n');
  }
}
