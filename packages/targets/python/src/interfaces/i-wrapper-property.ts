/** A property of a resource's `with_*` wrapper. */
export interface IWrapperProperty {
  /** The property's Python name. */
  propertyName: string;
  /** The wrapper class the property returns. */
  wrapperName: string;
}
