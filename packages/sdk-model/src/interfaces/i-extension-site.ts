import type { IExtensionNode } from './i-extension-node.js';

/**
 * One `x-stainless-*` or catalogued key found on an object of the spec, before it is judged.
 */
export interface IExtensionSite extends IExtensionNode {
  /** The key, for example `x-stainless-model`. */
  name: string;
  /** The JSON pointer of the object carrying the key. */
  nodePointer: string;
  /** The JSON pointer of the key itself, which is where a finding about it is located. */
  keyPointer: string;
}
