import type { TypeReference } from './i-type-reference.js';

/**
 * The type a method resolves to, decided after envelope unwrapping (F6).
 *
 * @remarks
 * Returned by `ResponseEnvelopeService.buildResponseType` and spread into the method model by the
 * binding, so the three fields always agree: an unwrapped property has its type here, and whether
 * the envelope requires it.
 */
export interface IResponseEnvelopeOutcome {
  /** The unwrapped property's type, else the success response's; `null` when it has no JSON body. */
  responseType: TypeReference | null;
  /** The envelope property unwrapped, or `null` when the response is returned as it is. */
  responseEnvelopeProperty: string | null;
  /** Whether the envelope lists the unwrapped property under `required`; `false` when none is. */
  isResponseEnvelopePropertyRequired: boolean;
}
