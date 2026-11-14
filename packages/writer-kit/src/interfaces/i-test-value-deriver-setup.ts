import type { TestValueDeriverService } from '../services/test-value-deriver.service.js';
import type { ITestValueParts } from './i-test-value-parts.js';

/** The test-value deriver a spec wires, and the parts it runs (`createTestValueDeriver`). */
export interface ITestValueDeriverSetup {
  /** The services the deriver runs. */
  parts: ITestValueParts;
  /** The deriver. */
  testValueDeriverService: TestValueDeriverService;
}
