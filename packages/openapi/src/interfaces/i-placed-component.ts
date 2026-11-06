import type { JsonValue } from '@stainlex/config';
import type { ISpecLocation } from '@stainlex/diagnostics';

import type { IPointerOrigin } from './i-pointer-origin.js';

/**
 * A node of another file that the bundler placed under `#/components/<section>/<name>`.
 */
export interface IPlacedComponent {
  /** The `components` section: `schemas`, `parameters`, `responses`, and so on. */
  section: string;
  /** The component's name in that section. */
  name: string;
  /** The component's RFC 6901 pointer in the bundled document. */
  pointer: string;
  /** The node with its own references rewritten, or `undefined` while it is still being copied. */
  content: JsonValue | undefined;
  /** The origins of the component and of everything inlined in it. */
  origins: IPointerOrigin[];
  /** The `$ref` that placed it. */
  referenceLocation: ISpecLocation | null;
  /** The node in its own file. */
  sourceLocation: ISpecLocation | null;
}
