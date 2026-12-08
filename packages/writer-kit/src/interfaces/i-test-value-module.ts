import type { TestValueDeriverService } from '../services/test-value-deriver.service.js';
import type { ITestValueParts } from './i-test-value-parts.js';

/**
 * The writer-kit test-value deriver as a target wires it (`createTestValueModule`): the deriver, and
 * the parts it runs, which a target's own writer also calls (the finder's omitted values and
 * warnings, a scalar's unconstrained value, the pruning of entries).
 */
export interface ITestValueModule {
  /** The services the deriver runs. */
  parts: ITestValueParts;
  /** The deriver. */
  testValueDeriverService: TestValueDeriverService;
}
