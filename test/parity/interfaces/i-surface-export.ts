import type { ISurfaceDeclaration } from './i-surface-declaration.js';

/** One public name of an SDK, at the qualified path a caller writes it under. */
export interface ISurfaceExport extends ISurfaceDeclaration {
  /**
   * The qualified path from the entry module: `default`, `Client`, `Client.Items.Item`. A namespace's
   * members are listed under the first path, in sorted order, that reaches the namespace.
   */
  path: string;
  /**
   * For a namespace, the path its members are listed under: its own path where it is first reached,
   * the first path elsewhere (`Client.ItemsResource` lists under `Client.Items`), so a diff can follow
   * a subtree that two SDKs reach in a different order. `null` for anything that is not a namespace.
   */
  membersListedAt: string | null;
  /**
   * Whether the path gives a type only: the declaration has no value side (an interface, a type
   * alias), or a re-export or import on the way to it is type-only (`export type { Client }`), so a
   * caller cannot use it as a value.
   */
  isTypeOnly: boolean;
}
