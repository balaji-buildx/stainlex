import type { TypeReference } from './i-type-reference.js';

/**
 * The type a method resolves to, decided after envelope unwrapping (F6).
 */
export interface IResponseEnvelopeOutcome {
  /** The unwrapped property's type, else the success response's; `null` when it has no JSON body. */
  responseType: TypeReference | null;
  /** The envelope property unwrapped, or `null` when the response is returned as it is. */
  responseEnvelopeProperty: string | null;
}
