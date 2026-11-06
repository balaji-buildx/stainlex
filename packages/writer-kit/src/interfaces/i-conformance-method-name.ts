/**
 * How a conformance driver reaches one SDK method from its neutral name, and how it lays out the
 * method's arguments.
 */
export interface IConformanceMethodName {
  /** The neutral target: resource keys, then the method key, joined with dots (`cards.transactions.list`). */
  neutral: string;
  /** The member names from the client to the method, the method's own name last (`['messages', 'countTokens']`). */
  memberPath: string[];
  /** The wire names of the arguments passed positionally, in the method's parameter order. */
  positionalArguments: string[];
  /** Whether the method takes a params object after its positional arguments. */
  hasParamsArgument: boolean;
}
