/**
 * What an OpenAPI object is, decided from where it sits in the document.
 *
 * @remarks
 * Kinds ending in `Map` or `List` are containers whose children are named by the user or counted;
 * the rest are objects that can carry extensions. `other` is any object the scan does not model, such
 * as `info`; it carries no placement, so an extension on it is misplaced.
 */
export enum SpecNodeKind {
  root = 'root',
  pathsMap = 'pathsMap',
  pathItem = 'pathItem',
  operation = 'operation',
  parameterList = 'parameterList',
  parameter = 'parameter',
  parametersMap = 'parametersMap',
  requestBody = 'requestBody',
  requestBodiesMap = 'requestBodiesMap',
  requestBodyContentMap = 'requestBodyContentMap',
  requestBodyMediaType = 'requestBodyMediaType',
  contentMap = 'contentMap',
  mediaType = 'mediaType',
  responsesMap = 'responsesMap',
  response = 'response',
  headersMap = 'headersMap',
  header = 'header',
  callbacksMap = 'callbacksMap',
  callback = 'callback',
  components = 'components',
  schemasMap = 'schemasMap',
  securitySchemesMap = 'securitySchemesMap',
  securityScheme = 'securityScheme',
  schema = 'schema',
  parameterSchema = 'parameterSchema',
  requestBodySchema = 'requestBodySchema',
  propertiesMap = 'propertiesMap',
  property = 'property',
  schemaList = 'schemaList',
  variantList = 'variantList',
  unionVariant = 'unionVariant',
  other = 'other',
}
