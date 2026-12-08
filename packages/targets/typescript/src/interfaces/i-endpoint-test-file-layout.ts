import type { IResourceLocation } from './i-resource-location.js';

/**
 * What surrounds the tests in an endpoint test file: the imports, the client, and how the tests are
 * run against it.
 */
export interface IEndpointTestFileLayout {
  /** The package the client is imported from, as a user imports it. */
  packageName: string;
  /** The client class. */
  className: string;
  /** Whether a tested method sends a file, so `toFile` is imported beside the client. */
  isToFileImported: boolean;
  /** The option lines the test client is built with, each ending in a comma. */
  optionLines: readonly string[];
  /** The `describe` title. */
  title: string;
  /** The tests, written. */
  tests: string;
  /**
   * The resource whose base class the tests also run against, with `enable_treeshaking`, or `null`
   * for a file that tests no resource (the client's own methods).
   */
  treeShakableResource: IResourceLocation | null;
}
