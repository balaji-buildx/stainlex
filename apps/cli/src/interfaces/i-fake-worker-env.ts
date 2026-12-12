import type {
  IMonitorWorkerEnv,
  InMemoryD1Database,
  InMemoryR2Bucket,
} from '@stainlex/monitor-runners/test-support';

/** A fake Worker `env`: the in-memory D1 and R2, and the variables and secrets as strings (a test fixture shape). */
export interface IFakeWorkerEnv {
  /** The `env` to invoke `scheduled` with. */
  env: IMonitorWorkerEnv;
  /** The in-memory D1 binding inside `env`. */
  database: InMemoryD1Database;
  /** The in-memory R2 binding inside `env`. */
  bucket: InMemoryR2Bucket;
}
