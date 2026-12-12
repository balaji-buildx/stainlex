import type { IMonitorHttpRequest } from '@stainlex/monitor';
import type { IChildProcessRequest } from '@stainlex/writer-kit';

import type { InMemoryS3ObjectClient } from './in-memory-s3.spec-support.js';
import type { ILambdaRunnerAdapters } from '../interfaces/i-lambda-runner-adapters.js';

/** The Lambda runner's adapters over memory, with what they were asked recorded (a test fixture shape). */
export interface ISpecLambdaAdapters {
  /** The adapters to build the handler over. */
  adapters: ILambdaRunnerAdapters;
  /** The in-memory bucket. */
  s3Client: InMemoryS3ObjectClient;
  /** Every HTTP request sent. */
  sent: IMonitorHttpRequest[];
  /** Every child process asked for. */
  processRequests: IChildProcessRequest[];
}
