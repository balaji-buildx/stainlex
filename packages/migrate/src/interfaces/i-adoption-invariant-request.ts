import type { DiagnosticCollector } from '@stainlex/diagnostics';

import type { IAdoptionIntegration } from './i-adoption-integration.js';
import type { IAdoptionLayout } from './i-adoption-layout.js';

/**
 * What `adopt` step 6 verifies: the commits step 5 made in the scratch clone.
 */
export interface IAdoptionInvariantRequest {
  /** The scratch clone, where `generated` points at G1 and the integrated branch at N1. */
  clonePath: string;
  /** The repository's layout, which names the integrated branch. */
  layout: IAdoptionLayout;
  /**
   * G0, G1, N0 and N1, and the paths whose hunks a human or the AST merge resolved: the AST
   * merge's paths after a clean pick, or the adoption conflict PR's paths when a caller verifies
   * an N1 that a merged review produced.
   */
  integration: IAdoptionIntegration;
  /**
   * The `extra-files` of `release-please-config.json`, repo-relative, left out of both checks
   * alongside the changelog and the manifest, which are always left out (repo adoption §4).
   */
  releaseManagedPaths: readonly string[];
  /** Receives `Adoption/CustomCodeChanged` (Fatal) when either check fails. */
  collector: DiagnosticCollector;
}
