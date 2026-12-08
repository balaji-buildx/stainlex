import { BaseStainlexClient, type ClientOptions } from './client-base';

export { BaseStainlexClient };
export type { ClientOptions };

/**
 * The typecheck-only stand-in for the generated client class, so the runtime's own files and its
 * `tests/` compile without a generated `src/client.ts`.
 */
export declare class StainlexClient extends BaseStainlexClient {}

export default StainlexClient;
