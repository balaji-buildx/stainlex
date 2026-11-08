import type { ITypeScriptSourceFile } from './i-typescript-source-file.js';

/**
 * The written files the client's namespace is read from (M2c task 118), so it names exactly what they
 * export and nothing they do not.
 */
export interface IClientNamespaceSource {
  /** `src/resources/index.ts`: each re-export's bindings become the namespace's, in order. */
  resourceIndexFile: ITypeScriptSourceFile;
  /** `src/pagination.ts`, or `null` when the SDK has no pagination scheme. */
  pagesFile: ITypeScriptSourceFile | null;
}
