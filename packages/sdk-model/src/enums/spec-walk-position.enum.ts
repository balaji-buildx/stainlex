/**
 * Where a node of the bundled spec sits, as the property-only walk of nullable components reads it
 * (`listPropertyOnlyNullableReferences`). Only a `$ref` at `propertyValue` is a property use; the
 * walk tells a `properties` map from a property or component that happens to be named `properties`
 * by position, never by key name alone (parity round 5, fix round 3).
 */
export enum SpecWalkPosition {
  /** The document root. */
  root = 'root',
  /** The `components` object. */
  components = 'components',
  /** A map of schemas by name: `components.schemas`. */
  schemaMap = 'schemaMap',
  /** A schema. */
  schema = 'schema',
  /** An object schema's `properties` map: each value is a property's schema. */
  propertiesMap = 'propertiesMap',
  /** One property's schema: a direct value of a `properties` map. */
  propertyValue = 'propertyValue',
  /** Any other node, such as a path, an operation or a response. */
  other = 'other',
  /** A free value, such as an example or an extension: nothing below it is a schema. */
  opaque = 'opaque',
}
