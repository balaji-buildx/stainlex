import type { IMonitorHttpRequest } from '@stainlex/monitor';

import type { IMonitorWorkerEnv } from '../interfaces/i-monitor-worker-env.js';
import type { InMemoryD1Database } from './in-memory-d1.spec-support.js';
import type { InMemoryR2Bucket } from './in-memory-r2.spec-support.js';

/** A Worker's bindings over memory, with the requests it sent recorded (a test fixture shape). */
export interface ISpecWorkerRig {
  /** The `env` to invoke the handler with. */
  env: IMonitorWorkerEnv;
  /** The in-memory D1 binding. */
  database: InMemoryD1Database;
  /** The in-memory R2 binding. */
  bucket: InMemoryR2Bucket;
  /** Every HTTP request sent, check steps and Slack posts alike. */
  sent: IMonitorHttpRequest[];
}
