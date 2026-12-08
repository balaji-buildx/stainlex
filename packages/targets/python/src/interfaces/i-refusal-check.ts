/**
 * One check of a refusal table. The first refused check names the refusal.
 */
export interface IRefusalCheck {
  /** Whether the shape is refused. */
  isRefused: boolean;
  /** What is refused, completing "… : <reason>" in the finding. */
  reason: string;
}
