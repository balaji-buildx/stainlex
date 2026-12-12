import type { IMethodModel } from '@stainlex/sdk-model';

import type { IMonitorStepConfig } from './i-monitor-step-config.js';

/**
 * A resource's `list` method and the step written for it: where a chained `retrieve` takes its id from (F48, design
 * §12).
 */
export interface IGenerateListSource {
  /** The `list` method, whose pagination names the items path. */
  method: IMethodModel;
  /** Its step, which gains the extraction. */
  step: IMonitorStepConfig;
}
