/**
 * The named slots of the client-core test templates, `runtime/tests/*.test.ts`: their own slot set,
 * apart from `ClientBaseSlot` (ruling 21-a). All three are block slots in `tests/index.test.ts`,
 * filled by `ClientCoreTestFileService`; `tests/buildHeaders.test.ts` has none. Unconfirmed name.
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
   * variable, and one case per string option that reads a variable or must be given.
   */
  testEnvironmentVariables = 'testEnvironmentVariables',
}
