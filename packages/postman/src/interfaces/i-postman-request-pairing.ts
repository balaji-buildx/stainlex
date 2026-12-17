import type { IPostmanMethodEntry } from './i-postman-method-entry.js';
import type { IPostmanRequestItem } from './i-postman-request-item.js';

/** One converter request with the SDK methods bound to its endpoint (F49 design §3.4, PC-5). */
export interface IPostmanRequestPairing {
  /** The converter's request item. */
  request: IPostmanRequestItem;
  /** The methods on the endpoint in walk order: the first owns the request, the rest are aliases named in its description. */
  entries: readonly IPostmanMethodEntry[];
}
