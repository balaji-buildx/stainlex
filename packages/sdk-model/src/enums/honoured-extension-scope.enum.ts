/**
 * Where an honoured extension takes effect (F8): outside its scope it is still not honoured, so it
 * raises `Config/NotYetHonoured` rather than being silently ignored (P1).
 */
export enum HonouredExtensionScope {
  /** At every placement the catalogue allows. */
  anywhere = 'anywhere',
  /** On a component schema, `#/components/schemas/<name>`, which it declares a model. */
  componentSchema = 'componentSchema',
  /** On the schema of a declared model, which it configures. */
  declaredModelSchema = 'declaredModelSchema',
  /** On a request body's schema, as a string naming its params type. */
  paramsTypeName = 'paramsTypeName',
  /** On a media type of a request body, which a method's request media types carry. */
  requestMediaType = 'requestMediaType',
  /** On the schema of a declared model, or on an operation, which a model or method carries. */
  declaredModelSchemaOrOperation = 'declaredModelSchemaOrOperation',
}
