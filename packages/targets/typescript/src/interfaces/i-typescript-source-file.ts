import type { ITypeScriptDeclaration } from './i-typescript-declaration.js';
import type { ITypeScriptImport } from './i-typescript-import.js';

/**
 * One generated TypeScript file before it is rendered: its imports, then its declarations.
 */
export interface ITypeScriptSourceFile {
  /** The POSIX path relative to the SDK root, for example `src/resources/accounts.ts`. */
  path: string;
  /** The import and re-export statements, in order. */
  imports: readonly ITypeScriptImport[];
  /** The top-level declarations, in order. */
  declarations: readonly ITypeScriptDeclaration[];
}
