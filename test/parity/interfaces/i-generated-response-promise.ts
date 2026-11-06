import type { IGeneratedResponseWithData } from './i-generated-response-with-data.js';

/**
 * What a generated SDK method returns: awaitable for the parsed body, and with the raw-response
 * methods of `APIPromise` (F18-a).
 */
export interface IGeneratedResponsePromise extends Promise<unknown> {
  /** Resolves to the raw response without reading its body. */
  asResponse(): Promise<Response>;
  /** Resolves to the parsed body, the raw response and the request's ID. */
  withResponse(): Promise<IGeneratedResponseWithData>;
}
