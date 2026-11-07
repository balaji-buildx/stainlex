import type { IMethodModel } from '@stainlex/sdk-model';

/**
 * A README example call, held in two parts so a section can add an options argument to it.
 */
export interface IReadmeExampleCall {
  /** What is called, for example `client.accounts.create`. */
  callee: string;
  /** The arguments, each as source text, in order. */
  args: readonly string[];
  /** The method the call invokes, so a section can ask whether it is paginated. */
  method: IMethodModel;
}
