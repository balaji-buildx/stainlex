/**
 * What `stainlex adopt` asks the pipeline to adopt (F46).
 */
export interface IAdoptRequest {
  /** The Stainless-generated repository to read: an absolute path to a clone or a mirror. It is never written. */
  repositoryPath: string;
  /** When Stainless was frozen (`--frozen-at`): a commit by its bot after this time is a finding. */
  frozenAt: Date;
}
