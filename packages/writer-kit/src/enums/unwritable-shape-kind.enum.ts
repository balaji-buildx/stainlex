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
  /** A method whose HTTP verb the client has no helper for. */
  httpMethod = 'httpMethod',
  /** A request body that is not JSON, such as `multipart/form-data`. */
  nonJsonRequestBody = 'nonJsonRequestBody',
  /** A success response that is not JSON, such as `application/octet-stream`. */
  nonJsonResponse = 'nonJsonResponse',
  /** A request media type that `x-stainless-only` keeps from the target. */
  excludedMediaType = 'excludedMediaType',
  /** A success response media type that `x-stainless-only` keeps from the target. */
  excludedResponseMediaType = 'excludedResponseMediaType',
  /** An `x-stainless-naming` override for the target. */
  namingOverride = 'namingOverride',
  /** Params sent in a header or a cookie. */
  paramsLocation = 'paramsLocation',
  /** A params field or argument whose local name is reserved, already used in the method or taken, or two params fields of one name. */
  unsafeLocalName = 'unsafeLocalName',
  /** An `allOf` composition whose parts declare one property with different types. */
  intersection = 'intersection',
  /** Declared models written as type aliases of each other in a cycle, which no target can declare. */
  aliasCycle = 'aliasCycle',
  /** A nested type that would hide a model of the same name inside its namespace. */
  hiddenModel = 'hiddenModel',
  /** A written type that uses a model the target leaves out. */
  excludedModelUsed = 'excludedModelUsed',
  /** A query or path parameter serialised with `content` (a JSON string) instead of `style`. */
  contentSerialisedParameter = 'contentSerialisedParameter',
  /** A path parameter that is a list or an object, which no URL segment carries without a serialisation. */
  pathParameterType = 'pathParameterType',
  /** A `custom: true` resource. */
  customResource = 'customResource',
  /** Two things the target would write to one file. */
  filePathCollision = 'filePathCollision',
  /** A client method named like another member of the client. */
  clientMemberCollision = 'clientMemberCollision',
  /** A security scheme the target cannot send: OAuth2, digest, or an API key outside a header. */
  securityScheme = 'securityScheme',
  /** More than one security scheme under per-endpoint security. */
  multipleSecuritySchemes = 'multipleSecuritySchemes',
  /** A client with no environment, so no default base URL. */
  noEnvironment = 'noEnvironment',
  /** No package name for the target, which its own tests import. */
  noPackageName = 'noPackageName',
  /** Object types nested deeper than the writer's formatter can format. */
  nestingDepth = 'nestingDepth',
  /** An `allOf` of scalars, or of a scalar and another part, that no one value satisfies. */
  scalarComposition = 'scalarComposition',
  /** A union whose every variant the config or the spec excludes from the target. */
  emptyUnion = 'emptyUnion',
  /** A scalar whose `pattern` or lengths no test value can be derived for (F35, D41). */
  testValue = 'testValue',
}
