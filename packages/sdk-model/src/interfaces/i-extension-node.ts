import type { IJsonObject } from '@stainlex/config';

import type { SpecNodeKind } from '../enums/spec-node-kind.enum.js';

/**
 * One object of the spec the scan is reading, with what it is and where it sits.
 */
export interface IExtensionNode {
  /** The object. */
  node: IJsonObject;
  /** What the object is, decided from where it sits. */
  kind: SpecNodeKind;
  /** The object's path from the document root, one segment per key or index. */
  segments: readonly string[];
}
