import { ParameterLocation } from '../enums/parameter-location.enum.js';

/** The one request and response media type M0 reads. */
export const jsonMediaType = 'application/json';

/**
 * The location each OpenAPI `in` value names, for a parameter and for an `apiKey` security scheme.
 *
 * @remarks
 * `body` has no `in` value: it is the SDK model's own location for a request-body property.
 */
export const parameterLocationByIn: ReadonlyMap<string, ParameterLocation> = new Map([
  ['path', ParameterLocation.path],
  ['query', ParameterLocation.query],
  ['header', ParameterLocation.header],
  ['cookie', ParameterLocation.cookie],
]);
