import type { DiagnosticJsonService, IDiagnostic } from '@stainlex/diagnostics';

import type { IDiagnosticsDelta } from '../interfaces/i-diagnostics-delta.js';

/**
 * Splits the findings of a base build and a head build into those the change introduced and those it
 * fixed (F40 "diagnostics introduced or fixed by the PR"): the one owner of that comparison, so the
 * action's `preview` mode and `stainlex preview` report the same delta.
 *
 * @remarks
 * A finding is the same in both builds when its code, severity, target and place are: the file and
 * JSON pointer in the spec, the file and key path in the config, the target and symbol in the
 * surface. Never its line, column or message, which move when a change inserts text above it, so a
 * pre-existing Warning that only moved is neither introduced nor fixed (F40 acceptance 3). Both
 * sides' paths are relative to their own workspace root, so the base's scratch copy compares equal.
 */
export class DiagnosticsDeltaService {
  /**
   * @param diagnosticJsonService - puts each diagnostic's keys in F4's order.
   */
  constructor(private readonly diagnosticJsonService: DiagnosticJsonService) {}

  /**
   * Compares the two builds' findings.
   *
   * @param base - the base build's findings.
   * @param head - the head build's findings.
   * @returns the head's findings the base lacks, and the base's the head lacks, each in its own
   *   build's order and in F4's key order.
   */
  compare(base: readonly IDiagnostic[], head: readonly IDiagnostic[]): IDiagnosticsDelta {
    const orderedBase = this.diagnosticJsonService.toOrderedDiagnostics(base);
    const orderedHead = this.diagnosticJsonService.toOrderedDiagnostics(head);
    const baseKeys = new Set(orderedBase.map((diagnostic) => this.toIdentityKey(diagnostic)));
    const headKeys = new Set(orderedHead.map((diagnostic) => this.toIdentityKey(diagnostic)));
    return {
      introduced: orderedHead.filter((diagnostic) => !baseKeys.has(this.toIdentityKey(diagnostic))),
      fixed: orderedBase.filter((diagnostic) => !headKeys.has(this.toIdentityKey(diagnostic))),
    };
  }

  /**
   * What makes two builds' findings the same finding: everything but the line, column, message and
   * fix.
   *
   * @returns the identity as one string.
   */
  private toIdentityKey({ code, severity, target, location }: IDiagnostic): string {
    const { spec, config, surface } = location;
    return JSON.stringify([
      code,
      severity,
      target,
      spec === null ? null : [spec.file, spec.jsonPointer],
      config === null ? null : [config.file, config.keyPath],
      surface === null ? null : [surface.target, surface.symbol],
    ]);
  }
}
