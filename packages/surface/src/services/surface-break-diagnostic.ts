import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import type { ISurfaceChange } from '../interfaces/i-surface-change.js';
import { describeSurfaceChange } from './surface-change-text.js';

/**
 * Builds the `Breaking/SurfaceChanged` diagnostic of one breaking change (F41), as `stainlex diff
 * --breaking` and the release PR's break detection both raise it.
 *
 * @param target - the target whose surface changed.
 * @param change - a change its compatibility rules judged `breaking`.
 * @returns the Error, located at the target's symbol so a `diagnostics.ignored` entry at
 *   `<target>:<symbol>` acknowledges it (stainlex-own, UNCONFIRMED).
 */
export function buildSurfaceBreakDiagnostic(target: string, change: ISurfaceChange): IDiagnostic {
  return {
    code: 'Breaking/SurfaceChanged',
    severity: DiagnosticSeverity.error,
    message: `The ${target} SDK's ${describeSurfaceChange(change)}, which breaks code written against the baseline.`,
    location: { spec: null, config: null, surface: { target, symbol: change.path } },
    target,
    fix: `Restore it, or acknowledge the break with a diagnostics.ignored entry for Breaking/SurfaceChanged at ${target}:${change.path} and a reason.`,
  };
}
