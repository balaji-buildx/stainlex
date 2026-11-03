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
  /** Params sent in a header or a cookie. */
  paramsLocation = 'paramsLocation',
  /** A params field whose local name is a reserved word, a name the method already uses, or taken by another field. */
  unsafeLocalName = 'unsafeLocalName',
  /** An `x-stainless-empty-object` object or model. */
  emptyObject = 'emptyObject',
  /** An `allOf` composition whose parts declare one property with different types. */
  intersection = 'intersection',
  /** A declared model whose schema is another model: not an object and not a type alias. */
  nonObjectModel = 'nonObjectModel',
  /** A nested type that would hide a model of the same name inside its namespace. */
  hiddenModel = 'hiddenModel',
  /** A written type that uses a model the target leaves out. */
  excludedModelUsed = 'excludedModelUsed',
  /** A query parameter serialised with `content` (a JSON string) instead of `style`. */
  contentSerialisedQuery = 'contentSerialisedQuery',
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
}
