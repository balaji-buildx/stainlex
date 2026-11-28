import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { GitRepositoryService } from '@stainlex/repo';
import type {
  BaselineCompileCheckService,
  ISurfaceReader,
  SurfaceDiffService,
} from '@stainlex/surface';

import type { WireComparisonService } from '../services/wire-comparison.service.js';
import type { WireRecordingService } from '../services/wire-recording.service.js';
import type { IParitySuite } from './i-parity-suite.js';

/**
 * The services `ParityRunnerService` runs the three parity checks with.
 */
export interface IParityRunnerParts {
  /** Resolves the baseline ref and writes its tree, in a fixture run. */
  gitRepositoryService: GitRepositoryService;
  /** Check 1's compile step (M6). */
  baselineCompileCheckService: BaselineCompileCheckService;
  /** The surface reader of every target that can be compared. */
  readers: readonly ISurfaceReader[];
  /** Check 2: diffs the baseline's public surface against the new SDK's. */
  surfaceDiffService: SurfaceDiffService;
  /** Check 1's run on the mock and check 3's recordings (task 630). */
  wireRecordingService: WireRecordingService;
  /** Check 3's comparison (output parity §5). */
  wireComparisonService: WireComparisonService;
  /** The compile and run commands of every target whose tests checks 1 and 3 can run. */
  suites: readonly IParitySuite[];
  /** The port the mock server listens on, on `127.0.0.1`. */
  mockPort: number;
  /** The port the recording proxy listens on, on `127.0.0.1`. */
  proxyPort: number;
  /**
   * Makes the collector the compile check reports into, which the runner discards: its failures
   * become parity differences, never `Breaking/BaselineTestFailed`.
   */
  createCollector: () => DiagnosticCollector;
}
