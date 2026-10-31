import type { IJsonObject, JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IPointerOrigin } from './i-pointer-origin.js';
import type { IPointerPositionIndex } from './i-pointer-position-index.js';
import type { ISpecSourceFile } from './i-spec-source-file.js';

/**
 * The state of one combine: the first root's document with later roots' paths and components
 * added to it, and the origins, files and positions that go with them.
 */
export interface ICombineRun {
  /** Receives every finding. */
  collector: DiagnosticCollector;
  /** The first root's data, which `info` comes from and later roots' `servers` and `security` are compared with. */
  firstData: IJsonObject;
  /** The merged `paths`, in root order. */
  paths: Map<string, JsonValue>;
  /** The merged `components`, sections in first-appearance order. */
  components: Map<string, JsonValue>;
  /** The origins of every root's kept subtrees. */
  origins: IPointerOrigin[];
  /** Every file read by any root, once each, in load order. */
  sourceFiles: ISpecSourceFile[];
  /** The identity of each file in `sourceFiles`. */
  sourceFileKeys: Set<string>;
  /** Each file's own position index. */
  positionsByFile: Map<string, IPointerPositionIndex>;
}
