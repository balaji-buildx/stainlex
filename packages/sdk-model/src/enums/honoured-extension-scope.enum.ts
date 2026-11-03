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
  /**
   * On an operation, a declared model's schema, a property or a union variant, which carry a
   * deprecation.
   */
  deprecationPlacement = 'deprecationPlacement',
  /**
   * On a declared model's schema, a property or a union variant, which are excluded from the targets
   * the extension names.
   */
  targetInclusionPlacement = 'targetInclusionPlacement',
  /** On a request body's schema, as a string naming its params type. */
  paramsTypeName = 'paramsTypeName',
  /** On a media type of a request body, which a method's request media types carry. */
  requestMediaType = 'requestMediaType',
  /** On a schema that is not a declared model's: an inline schema or an undeclared component. */
  undeclaredSchema = 'undeclaredSchema',
}
