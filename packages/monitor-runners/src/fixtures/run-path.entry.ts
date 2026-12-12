import {
  BundledApiModelLoader,
  GlobalClock,
  GlobalMonotonicClock,
  GlobalRandom,
  GlobalTimer,
  InMemoryMonitorFileSource,
  NoRunLease,
  PrecompiledValidatorSource,
  RefusingScriptSandbox,
  WebhookSlackNotifier,
  runMonitorOnce,
} from '@stainlex/monitor';

import { target } from './monitor-data.mjs';

/**
 * A Workers entry that reaches every part the Cloudflare entry (task 1031) binds from `@stainlex/monitor`, so the scan
 * proves the run path's barrels drop their Node modules, and `monitor-data.mjs` stays an import of the runtime.
 */
export const runPath = [
  BundledApiModelLoader,
  GlobalClock,
  GlobalMonotonicClock,
  GlobalRandom,
  GlobalTimer,
  InMemoryMonitorFileSource,
  NoRunLease,
  PrecompiledValidatorSource,
  RefusingScriptSandbox,
  WebhookSlackNotifier,
  runMonitorOnce,
  target,
];
