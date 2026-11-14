/** One `overload` of a streaming method. */
export interface IStreamOverload {
  /** The `stream` annotation. */
  annotation: string;
  /** Whether it follows the required arguments. */
  isAfterRequired: boolean;
  /** The return type text. */
  returnText: string;
}
