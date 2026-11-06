/**
 * How the driver reaches one SDK method from its neutral name, and how it lays out the arguments.
 *
 * @remarks
 * Mirrors writer-kit's `IConformanceMethodName` (see `i-conformance-name-pair.ts`).
 */
export interface IConformanceMethodName {
  /** The neutral target: resource keys, then the method key, joined with dots. */
  neutral: string;
  /** The member names from the client to the method, the method's own name last. */
  memberPath: string[];
  /** The wire names of the arguments passed positionally, in the method's parameter order. */
  positionalArguments: string[];
  /** Whether the method takes a params object after its positional arguments. */
  hasParamsArgument: boolean;
}
