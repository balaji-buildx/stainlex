/** The class names a resource module exports, under the resource's name. */
export interface IResourceExportedNames {
  /** The resource's Python name. */
  resourceName: string;
  /** The class names the resource module declares, in declaration order. */
  names: string[];
}
