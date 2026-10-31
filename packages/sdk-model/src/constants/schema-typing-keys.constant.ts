/**
 * The keys that give a schema a type of its own.
 *
 * @remarks
 * A schema with none of them is a bare `{}` (`Schema/ObjectHasNoProperties`) or, as an `allOf` entry,
 * a fragment that only adds `required` or documentation to the entries beside it.
 */
export const schemaTypingKeys = [
  'type',
  'properties',
  'items',
  'allOf',
  'anyOf',
  'oneOf',
  'enum',
  'const',
  'additionalProperties',
] as const;
