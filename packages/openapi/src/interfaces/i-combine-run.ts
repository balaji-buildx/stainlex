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
  /** The merged `paths` and `webhooks`, each by path or name, in root order. */
  pathSections: Map<string, Map<string, JsonValue>>;
  /** The merged `components`, sections in first-appearance order. */
  components: Map<string, JsonValue>;
  /** The merged `tags`, in root order. */
  tags: JsonValue[];
  /** The top-level keys that are neither merged nor compared, such as `x-` extensions, by key. */
  extraKeys: Map<string, JsonValue>;
  /** The origins of every root's kept subtrees. */
  origins: IPointerOrigin[];
  /** Every file read by any root, once each, in load order. */
  sourceFiles: ISpecSourceFile[];
  /** The identity of each file in `sourceFiles`. */
  sourceFileKeys: Set<string>;
  /** Each file's own position index, by the one spelling of the file's path the combine uses. */
  positionsByFile: Map<string, IPointerPositionIndex>;
  /** The spelling the combine uses for each file, by the file's identity. */
  canonicalFiles: Map<string, string>;
  /** The canonical spelling of each other spelling of a file's path that a later root used. */
  fileAliases: Map<string, string>;
}
