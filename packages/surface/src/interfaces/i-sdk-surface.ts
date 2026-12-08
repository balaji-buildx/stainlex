import type { ISurfaceExport } from './i-surface-export.js';
import type { ISurfaceResourceMethod } from './i-surface-resource-method.js';

/**
 * The normalised public surface of one TypeScript SDK, read from its entry module (design §3.1). Every
 * list is sorted by ordinal comparison, so the same SDK gives the same model on every OS.
 */
export interface ISdkSurface {
  /** Every public name: the entry's exports and, recursively, the members of exported namespaces. */
  exports: ISurfaceExport[];
  /** The default-exported client's resource methods; empty when nothing is default-exported. */
  resourceMethods: ISurfaceResourceMethod[];
  /**
   * The SDK's module files reachable from the entry, relative to the entry's directory with `/`
   * separators and without the extension, so `client.d.ts` and `client.ts` both read `client`.
   */
  files: string[];
}
