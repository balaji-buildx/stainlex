/**
 * What kind of SDK-model shape a target writer cannot write yet (design §3C, G22, G47-I5).
 *
 * @remarks
 * Every refusal a writer makes is one of these, found at the SDK-model stage by the writer's
 * `findUnwritableShapes`, so `lint` and `build` report the same `Unsupported/NotYetWritten` findings.
 * One kind per distinct refusal, so a finding can be told apart without parsing its text.
 */
export enum UnwritableShapeKind {
  /** A JSON request body that yields no body parameter (`UnmodelledShapeKind.jsonBodyWithoutFields`). */
  jsonBodyWithoutFields = 'jsonBodyWithoutFields',
  /** A `$ref` the SDK model cannot follow (`UnmodelledShapeKind.unresolvedReference`). */
  unresolvedReference = 'unresolvedReference',
  /** A method whose HTTP verb the client has no helper for. */
  httpMethod = 'httpMethod',
  /** A request body that is not JSON, such as `multipart/form-data`. */
  nonJsonRequestBody = 'nonJsonRequestBody',
  /** A success response that is not JSON, such as `application/octet-stream`. */
  nonJsonResponse = 'nonJsonResponse',
  /** A parameter whose `default` is sent when omitted (`x-stainless-useDefault`). */
  sentDefault = 'sentDefault',
  /** A request media type that `x-stainless-only` keeps from the target. */
  excludedMediaType = 'excludedMediaType',
  /** An `x-stainless-naming` override for the target. */
  namingOverride = 'namingOverride',
  /** A request body that is not an object, sent as one parameter. */
  wholeBodyParameter = 'wholeBodyParameter',
  /** A required or soft-required parameter whose type is a constant. */
  requiredConstant = 'requiredConstant',
  /** A positional parameter that is not in the path. */
  positionalOutsidePath = 'positionalOutsidePath',
  /** A path parameter in the params object, as in a method with two path parameters. */
  nonPositionalPathParameter = 'nonPositionalPathParameter',
  /** Params sent in a header or a cookie, or in more than one place. */
  paramsLocation = 'paramsLocation',
  /** Non-positional parameters with no params type name. */
  unnamedParams = 'unnamedParams',
  /** A union type. */
  union = 'union',
  /** An `x-stainless-empty-object` object or model. */
  emptyObject = 'emptyObject',
  /** An object merged with a type no object can merge (`allOf`, or `oneOf`/`anyOf` beside properties). */
  intersection = 'intersection',
  /** An object composing declared models through `allOf`. */
  composition = 'composition',
  /** An object with both properties and `additionalProperties`, or a model with `additionalProperties`. */
  propertiesWithAdditionalProperties = 'propertiesWithAdditionalProperties',
  /** A model linked to a params model (`param_model`). */
  paramsModel = 'paramsModel',
  /** A declared model whose schema is a union or another model: not an object and not a type alias. */
  nonObjectModel = 'nonObjectModel',
  /** A model with the legacy array suffix (`x-stainless-typescript-use-array-suffix`). */
  arraySuffix = 'arraySuffix',
  /** A nested type that would hide a model of the same name inside its namespace. */
  hiddenModel = 'hiddenModel',
  /** A written type that uses a model the target leaves out. */
  excludedModelUsed = 'excludedModelUsed',
  /** A `custom: true` resource. */
  customResource = 'customResource',
  /** Two things the target would write to one file. */
  filePathCollision = 'filePathCollision',
  /** A client method named like another member of the client. */
  clientMemberCollision = 'clientMemberCollision',
  /** A security scheme the target cannot send. */
  securityScheme = 'securityScheme',
  /** More than one security scheme. */
  multipleSecuritySchemes = 'multipleSecuritySchemes',
  /** An `x-stainless-auth` `scheme_keyword`. */
  authKeyword = 'authKeyword',
  /** A client with no environment, so no default base URL. */
  noEnvironment = 'noEnvironment',
  /** No package name for the target, which its own tests import. */
  noPackageName = 'noPackageName',
  /** Object types nested deeper than the writer's formatter can format. */
  nestingDepth = 'nestingDepth',
}
