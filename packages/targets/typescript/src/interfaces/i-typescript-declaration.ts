import type { TypeScriptDeclarationKind } from '../enums/typescript-declaration-kind.enum.js';
import type { ITypeScriptMember } from './i-typescript-member.js';

/**
 * One top-level declaration of a generated TypeScript file, built from the SDK model and rendered
 * once by `SourceFileRendererService`.
 *
 * @remarks
 * Builders describe what to declare; only the renderer knows the keywords and punctuation, so the
 * rendering of a construct cannot drift between the client and resource files.
 */
export interface ITypeScriptDeclaration {
  /** Which construct this is. */
  kind: TypeScriptDeclarationKind;
  /** The declared name, for example `Accounts` or `AccountCreateParams`. */
  name: string;
  /** Whether it is prefixed with `export`. */
  isExported: boolean;
  /** The JSDoc text, without comment markers, or `null` for none. */
  docComment: string | null;
  /** What an interface or class extends, without the keyword, or `null`. */
  heritage: string | null;
  /** The body of an interface, class or namespace, in order. Empty for the other kinds. */
  members: readonly ITypeScriptMember[];
  /**
   * The right-hand side of a type alias, constant or assignment, or `null` for the kinds with a
   * body.
   */
  initializer: string | null;
}
