import { GlobalMonotonicClock, NodeHttpRequester } from '@stainlex/monitor';

import * as monitorData from './monitor-data.mjs';
import { createWorkersModule } from './services/cloudflare-workers.handler-factory.js';

/**
 * The Cloudflare Workers entry (F48, M16 appendix §A.4): the runtime build bundles this file to
 * `dist/runtime/cloudflare-workers/index.mjs`, the `main` of `wrangler.toml`, whose cron trigger calls the default
 * export's `scheduled`.
 *
 * @remarks
 * A module Worker: the D1 and R2 bindings and the variables arrive in each invocation's `env`, so the parts are built
 * per invocation. Requests go through `fetch`, which Workers provides; the monotonic clock only times each exchange,
 * which is I/O. The default export is the runtime's only export: workerd reads every named export of the main module
 * as an entrypoint.
 */
export default createWorkersModule(monitorData, new NodeHttpRequester(new GlobalMonotonicClock()));
