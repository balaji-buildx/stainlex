/**
 * The spec support other packages' specs import as `@stainlex/monitor-runners/test-support` (F48, M16 task 1041): the
 * Cloud Storage fake and the client built against it, so no spec reaches real GCP.
 */
export { FakeGcsServer } from './fake-gcs-server.spec-support.js';
export { createGcsClient } from './gcs.spec-support.js';
export { InMemoryS3ObjectClient } from './in-memory-s3.spec-support.js';
export { buildMonitorRuntimes } from '../../tools/bundle-monitor-runtimes.mjs';
