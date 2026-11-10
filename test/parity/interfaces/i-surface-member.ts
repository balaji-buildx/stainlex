import type { SurfaceMemberKind } from '../enums/surface-member-kind.enum.js';
import type { ISurfaceSignature } from './i-surface-signature.js';
import type { ISurfaceType } from './i-surface-type.js';

/**
 * One public or protected member of a class, an interface or an object type alias. Inherited members
 * are included, so an `extends` and an inlined copy of the same members compare equal.
 */
export interface ISurfaceMember {
  /** The member's name; a constructor's is `constructor`. */
  name: string;
  /** What the member is. */
  kind: SurfaceMemberKind;
  /** Whether it is a static class member. */
  isStatic: boolean;
  /** Whether it is `protected`: subclass surface rather than caller surface. */
  isProtected: boolean;
  /** Whether it is optional (a question token). */
  isOptional: boolean;
  /** A property's type; `null` for a method or a constructor. */
  type: ISurfaceType | null;
  /** A method's or a constructor's signatures, in declaration order; empty for a property. */
  signatures: ISurfaceSignature[];
}
