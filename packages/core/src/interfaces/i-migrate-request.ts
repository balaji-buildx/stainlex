import type { IBuildSourceRequest } from './i-build-source-request.js';

/**
 * What `stainlex migrate` asks the pipeline to report on (F46, F42).
 *
 * @remarks
 * It carries the run's inputs as a build request does, but nothing a build alone reads, and not
 * `failOn`: `migrate` always fails on an unsuppressed Error or Fatal.
 */
export type IMigrateRequest = Omit<IBuildSourceRequest, 'scratchOutputRoot'>;
