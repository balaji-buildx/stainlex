import type { JsonValue } from '@stainlex/config';

/**
 * What one extension shape asks of a value.
 */
export interface IExtensionShapeRule {
  /** The requirement, completing "must be …". */
  description: string;
  /**
   * Checks a value.
   *
   * @param value - the extension's value, or `undefined` when the key is absent.
   * @returns `true` when the value has the shape.
   */
  isSatisfiedBy(value: JsonValue | undefined): boolean;
}
