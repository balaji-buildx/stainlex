import type { EndpointTestSkipService } from '../services/endpoint-test-skip.service.js';
import type { TestValueFindingService } from '../services/test-value-finding.service.js';
import type { TestValueService } from '../services/test-value.service.js';
import type { TypePositionService } from '../services/type-position.service.js';
import type { TypeScriptNamingService } from '../services/typescript-naming.service.js';

/**
 * The services `EndpointTestFileService` runs.
 *
 * @remarks
 * Grouped because they travel together and the constructor would otherwise pass the parameter cap.
 */
export interface IEndpointTestFileParts {
  /** Cases the method, option and argument names. */
  typeScriptNamingService: TypeScriptNamingService;
  /** Finds why no test of an operation can pass against a mock. */
  testValueFindingService: TestValueFindingService;
  /** Derives the value each parameter and client option is given. */
  testValueService: TestValueService;
  /** Builds the request scope the values are derived in. */
  typePositionService: TypePositionService;
  /** Writes a test that is generated as skipped, whatever skips it. */
  endpointTestSkipService: EndpointTestSkipService;
}
