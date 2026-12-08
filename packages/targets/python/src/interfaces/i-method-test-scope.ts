import type { IMethodTestContext } from './i-method-test-context.js';
import type { IPythonAnnotation } from './i-python-annotation.js';
import type { IResourceMethodParts } from './i-resource-method-parts.js';

/**
 * One method's tests in one class (`PythonMethodTestService`): the method as read, its context,
 * the class's flavour and the type each test checks the result against.
 */
export interface IMethodTestScope {
  /** The method, read for the class's flavour. */
  parts: IResourceMethodParts;
  /** The resource, the client and the method reader's context. */
  context: IMethodTestContext;
  /** Whether the tests are the async class's. */
  isAsync: boolean;
  /** The result's type: the page class of a paginated method, else the response. */
  resultType: IPythonAnnotation;
  /** Why the method's tests are generated as skipped (`skip_test_reason`, `disable_mock_tests`), or `null`. */
  skipReason: string | null;
}
