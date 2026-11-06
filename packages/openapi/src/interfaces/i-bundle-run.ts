import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { ILoadedSpecFile } from './i-loaded-spec-file.js';
import type { IPlacedComponent } from './i-placed-component.js';
import type { IPointerPositionIndex } from './i-pointer-position-index.js';
import type { IReferenceBoundary } from './i-reference-boundary.js';
import type { ISpecLoadScope } from './i-spec-load-scope.js';
import type { ISpecSourceFile } from './i-spec-source-file.js';

/**
 * The state of one bundle: what has been read, placed and is being inlined.
 */
export interface IBundleRun {
  /** Receives every finding. */
  collector: DiagnosticCollector;
  /** The root spec file. Its own `#` references stay as they are. */
  rootFile: ILoadedSpecFile;
  /** The directory the root's local `$ref`s are confined to (D51). */
  referenceBoundary: IReferenceBoundary;
  /** Whether remote documents may be fetched, the load's fetches and the local files it tried to read, shared by all its roots. */
  loadScope: ISpecLoadScope;
  /** Every file read so far, by file key (a remote one by its URL), so each is read once. */
  filesByKey: Map<string, ILoadedSpecFile>;
  /** Every file read so far, in load order. */
  sourceFiles: ISpecSourceFile[];
  /** Each file's position index, by its `/`-separated path. */
  positionsByFile: Map<string, IPointerPositionIndex>;
  /** The internal `$ref` each placed target was given, by target key. */
  assignedReferences: Map<string, string>;
  /** The bundled pointer of each target being inlined right now, by target key. */
  expandingReferences: Map<string, string>;
  /** Every placed component, by section and name, in first-reference order. */
  placedComponents: Map<string, IPlacedComponent>;
}
