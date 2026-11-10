import type { ISurfaceDeclaration } from './i-surface-declaration.js';

/** One public name of an SDK, at the qualified path a caller writes it under. */
export interface ISurfaceExport extends ISurfaceDeclaration {
  /**
   * The qualified path from the entry module: `default`, `Client`, `Client.Items.Item`. A namespace's
   * members are listed under the first path, in sorted order, that reaches the namespace.
   */
  path: string;
}
