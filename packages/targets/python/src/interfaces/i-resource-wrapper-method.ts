/**
 * One method a resource's wrapper classes assign: its name and whether its response is binary.
 * Unconfirmed name.
 */
export interface IResourceWrapperMethod {
  /** The method's Python name. */
  name: string;
  /** Whether the method returns a binary response, which the custom wrappers assign. */
  isBinaryResponse: boolean;
}
