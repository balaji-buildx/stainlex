import type { IShapeSubject } from './i-shape-subject.js';

/**
 * One reason the skeleton cannot write a security scheme of the client.
 */
export interface IAuthSchemeRefusal {
  /** The scheme, located at its spec node. */
  subject: IShapeSubject;
  /** What is refused, completing "… : <reason>" in the finding. */
  reason: string;
}
