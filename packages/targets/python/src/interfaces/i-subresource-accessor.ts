import type { IResourceClassNames } from './i-resource-class-names.js';

/**
 * A sub-resource as its parent's module reaches it: the cached property that builds it on each of
 * the parent's six classes (`I resources/classifications/classifications.py:20-22,73-75@12b6674`).
 */
export interface ISubresourceAccessor {
  /** The property's name: the sub-resource's snake_case name, such as `universal`. */
  propertyName: string;
  /**
   * The module its classes are imported from, as a dotted path from the package root, such as
   * `resources.classifications.universal`.
   */
  modulePath: string;
  /** Its six class names. */
  classNames: IResourceClassNames;
}
