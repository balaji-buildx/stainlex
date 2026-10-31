/**
 * Each `components` section of the OpenAPI 3.0 document an upgrade produces, with the top-level
 * Swagger 2 section it was written in. The one place that knows the correspondence.
 */
export const swagger2ComponentSections: ReadonlyMap<string, string> = new Map([
  ['schemas', 'definitions'],
  ['parameters', 'parameters'],
  ['responses', 'responses'],
  ['securitySchemes', 'securityDefinitions'],
]);

/** The media type the upgrade gives a request body when neither the operation nor the spec names one. */
export const swagger2DefaultConsumes = 'application/json';

/** The media type the upgrade gives a response when neither the operation nor the spec names one. */
export const swagger2DefaultProduces = '*/*';

/** The `in` values of a Swagger 2 parameter that become the OpenAPI `requestBody`, not a parameter. */
export const swagger2BodyLocations: readonly string[] = ['body', 'formData'];

/** Matches a `$ref` to a global parameter, `#/parameters/<name>`. The first capture is the name. */
export const swagger2ParameterReference = /^#\/parameters\/([^/]+)$/;
