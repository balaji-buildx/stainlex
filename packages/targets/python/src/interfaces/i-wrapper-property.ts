import type { IWrapperPropertyDocstring } from './i-wrapper-property-docstring.js';

/** A property of a resource's `with_*` wrapper. */
export interface IWrapperProperty {
  /** The property's Python name. */
  propertyName: string;
  /** The wrapper class the property returns. */
  wrapperName: string;
  /** Its docstring's fixed text. */
  docstring: IWrapperPropertyDocstring;
}
