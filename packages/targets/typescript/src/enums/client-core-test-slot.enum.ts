/**
 * The named slots of the client-core test templates, `runtime/tests/*.test.ts`: their own slot set,
 * apart from `ClientBaseSlot` (ruling 21-a). All are block slots, filled by `ClientCoreTestFileService`:
 * the first three in every test that builds a client, `testEnvironmentVariables` in `tests/index.test.ts`
 * and `testIdempotencyHeader` in `tests/idempotency.test.ts`; `tests/buildHeaders.test.ts` and
 * `tests/stringifyQuery.test.ts` have none. Unconfirmed name.
 */
export enum ClientCoreTestSlot {
  /** Block: the import of the client class, by the SDK's package name as a user imports it. */
  testClientImport = 'testClientImport',
  /**
   * Block: the `requiredOptions` entries, one `name: value,` per option the test client sets, with
   * the placeholder values the endpoint tests use.
   */
  testClientOptions = 'testClientOptions',
  /**
   * Block: everything the tests know about the client's environment variables and environments: the
   * base URL variable, whether a base URL is required, the environments that need no server
   * variable, one case per string option that reads a variable or must be given, and the log
   * variable's name.
   */
  testEnvironmentVariables = 'testEnvironmentVariables',
  /** Block: the `idempotencyHeader` constant, the name of the header that carries the key. */
  testIdempotencyHeader = 'testIdempotencyHeader',
}
