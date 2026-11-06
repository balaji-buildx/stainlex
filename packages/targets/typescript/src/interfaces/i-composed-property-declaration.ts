/**
 * One declaration of a property by one part of a composed type, for the comparison of the types
 * the parts give it.
 */
export interface IComposedPropertyDeclaration {
  /** The property's wire name. */
  wireName: string;
  /** The part that declares it, as `IComposedPart.label`. */
  label: string;
  /** The type the part gives it, as the TypeScript writer writes it. */
  typeText: string;
  /** Whether the type is an inline object, which is a type of its own under each part. */
  isInlineObject: boolean;
}
