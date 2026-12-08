import type { TestValueDeriverService, TestValueFindingService } from '@stainlex/writer-kit';

import type { ComposedTypeService } from '../services/composed-type.service.js';
import type { EndpointTestSkipService } from '../services/endpoint-test-skip.service.js';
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
  /**
   * Finds why no test of an operation can pass against a mock, and describes a value with no valid
   * derivation as a `Test/ValueOmitted` warning.
   */
  testValueFindingService: TestValueFindingService;
  /** Writes the value each parameter and client option is given. */
  testValueService: TestValueService;
  /** Selects the body fields a params object fills. */
  testValueDeriverService: TestValueDeriverService;
  /** Builds the request scope the values are derived in. */
  typePositionService: TypePositionService;
  /** Decides what a composition of scalars is, for the request types' reader. */
  composedTypeService: ComposedTypeService;
  /** Writes a test that is generated as skipped, whatever skips it. */
  endpointTestSkipService: EndpointTestSkipService;
}
