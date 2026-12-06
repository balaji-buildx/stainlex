import type { ParameterLocation, TypeReference } from '@stainlex/sdk-model';

/**
 * One field of a generated class: a model's or an inline object's property, or one of a method's
 * params, read the same way whichever it comes from.
 */
export interface IPythonField {
  /** The name the SDK gives it, before Python casing: a property's wire name, or a param's name. */
  name: string;
  /** The name it travels under on the wire, written as an alias when Python casing changes it. */
  wireName: string;
  /** Its type. */
  type: TypeReference;
  /** Whether the class requires it. */
  isRequired: boolean;
  /**
   * Where a method's param travels, which orders a params class that holds both query and body
   * fields (`orderRequestFields`); `null` for a property.
   */
  location: ParameterLocation | null;
  /** Its docstring's text: the property's or param's description, or `null` for none. */
  description: string | null;
}
