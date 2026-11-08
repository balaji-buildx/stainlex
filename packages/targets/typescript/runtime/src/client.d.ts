import { BaseStainlexClient } from './client-base';

export type { BaseStainlexClient };

/**
 * The typecheck-only stand-in for the generated client class, so the runtime's own files and its
 * `tests/` compile without a generated `src/client.ts`.
 */
export declare class StainlexClient extends BaseStainlexClient {}

export default StainlexClient;
