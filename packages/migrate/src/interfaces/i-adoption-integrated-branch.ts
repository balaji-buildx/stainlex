/**
 * The integrated branch of a repo being adopted, as `AdoptionLayoutService` found it.
 */
export interface IAdoptionIntegratedBranch {
  /** The branch's short name: `next` or `main`. */
  name: string;
  /** The ref to read it through: the local head when there is one, else the remote-tracking ref. */
  ref: string;
}
