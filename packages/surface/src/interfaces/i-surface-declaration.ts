import type { SurfaceDeclarationKind } from '../enums/surface-declaration-kind.enum.js';
import type { ISurfaceMember } from './i-surface-member.js';
import type { ISurfaceSignature } from './i-surface-signature.js';
import type { ISurfaceType } from './i-surface-type.js';

/** The declaration a public export resolves to, after every re-export and import alias. */
export interface ISurfaceDeclaration {
  /** The name it is declared under, which an export may rename (`default` declares `Client`). */
  declaredName: string;
  /**
   * The module it is declared in, relative to the entry's directory and without its extension
   * (`resources/messages/messages`); `null` for a declaration with no source file.
   */
  declaredIn: string | null;
  /** What it is, sorted; a class merged with a namespace has both kinds. */
  kinds: SurfaceDeclarationKind[];
  /** The names a class or interface extends or implements, normalised, in source order. */
  bases: string[];
  /** A type alias's aliased type, or a variable's type; `null` otherwise. */
  type: ISurfaceType | null;
  /**
   * The members of a class, an interface, a type alias written as an object literal or an
   * intersection, or an enum, sorted by name, then static after instance; a constructor sorts as
   * `constructor`.
   */
  members: ISurfaceMember[];
  /** A function's call signatures, in declaration order; empty otherwise. */
  signatures: ISurfaceSignature[];
}
