import type { IDiagnostic } from '@stainlex/diagnostics';

import type { IPostmanMethodEntry } from './i-postman-method-entry.js';
import type { IPostmanRequestItem } from './i-postman-request-item.js';

/** One converter request with the SDK methods bound to its endpoint (F49 design §3.4, PC-5). */
export interface IPostmanRequestPairing {
  /** The converter's request item. */
  request: IPostmanRequestItem;
  /** The methods on the endpoint in walk order: the first owns the request, the rest are aliases named in its description. */
  entries: readonly IPostmanMethodEntry[];
}

/** What matching the converter's requests to the SDK's methods found. */
export interface IPostmanRequestPairingResult {
  /** The pairings, in the SDK's walk order of each pairing's first entry. */
  pairings: readonly IPostmanRequestPairing[];
  /** The converter requests no method matches: endpoints the SDK does not configure, or a key fault. */
  unmatchedRequests: readonly IPostmanRequestItem[];
  /** The kept methods no converter request matches, in walk order. */
  unconvertedMethods: readonly IPostmanMethodEntry[];
  /** How many spec endpoints the SDK does not configure: counted, raising no finding (`endpointsNotInSdk`). */
  requestsNotInSdk: number;
  /** `Postman/RequestUnmatched` and `Postman/MethodNotConverted` findings, one per item above. */
  diagnostics: readonly IDiagnostic[];
}
