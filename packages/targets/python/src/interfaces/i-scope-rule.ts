/**
 * One thing the Python skeleton refuses about a subject of the SDK model: an option, a resource, a
 * method or a model. Unconfirmed name.
 */
export interface IScopeRule<TSubject> {
  /** What is refused, completing "… : <reason>" in the finding. */
  reason: string;
  /**
   * @param subject - the subject.
   * @returns `true` when the skeleton cannot write the subject because of this.
   */
  isRefused(subject: TSubject): boolean;
}
