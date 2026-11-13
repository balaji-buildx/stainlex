import type { IPythonAnnotation } from './i-python-annotation.js';

/**
 * What a method that does not answer with a JSON model returns, read from the SDK model.
 * Unconfirmed name.
 */
export interface IBodyResponseParts {
  /** The response as the call's `cast_to` and the return annotation: `BinaryAPIResponse` or `str`. */
  response: IPythonAnnotation;
  /** The media type the call asks for in `Accept`. */
  acceptMediaType: string;
  /** Whether the response is binary, and so assigned through the custom wrappers. */
  isBinary: boolean;
}
