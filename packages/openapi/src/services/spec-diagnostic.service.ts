import {
  type DiagnosticCollector,
  DiagnosticSeverity,
  type IDiagnostic,
  type ISpecLocation,
  PipelineStoppedException,
} from '@stainlex/diagnostics';

/**
 * Builds and records the diagnostics F1 raises, so each code is declared with one severity in one
 * place.
 */
export class SpecDiagnosticService {
  /**
   * Records a fatal finding and stops the run.
   *
   * @param collector - the run's collector.
   * @param location - where the finding points, or `null` for a finding about the whole file.
   * @param message - one sentence in the user's terms.
   * @throws PipelineStoppedException always, carrying the diagnostic it recorded.
   */
  raiseFatal(
    collector: DiagnosticCollector,
    location: ISpecLocation | null,
    message: string,
  ): never {
    const diagnostic = this.build(
      'OpenAPISpecFatalError',
      DiagnosticSeverity.fatal,
      location,
      message,
    );
    collector.add(diagnostic);
    throw new PipelineStoppedException(diagnostic);
  }

  /**
   * Records a mapping key that appears twice in the spec. The run carries on.
   *
   * @param collector - the run's collector.
   * @param location - the repeated key's second or later occurrence.
   * @param key - the repeated key.
   */
  reportDuplicateKey(collector: DiagnosticCollector, location: ISpecLocation, key: string): void {
    collector.add(
      this.build(
        'OAS/DuplicateKey',
        DiagnosticSeverity.error,
        location,
        `The key '${key}' appears more than once in the same mapping, so the last value would silently win.`,
      ),
    );
  }

  /**
   * Records a spec node that does not have the shape OpenAPI requires. The run carries on, so
   * every such node is reported in one pass.
   *
   * @param collector - the run's collector.
   * @param location - the offending node, or the nearest ancestor that has a position.
   * @param message - what is wrong, in the user's terms.
   */
  reportNotValid(
    collector: DiagnosticCollector,
    location: ISpecLocation | null,
    message: string,
  ): void {
    collector.add(this.build('OAS/NotValid', DiagnosticSeverity.error, location, message));
  }

  /**
   * Records a `$ref` that cannot be resolved. The run carries on.
   *
   * @param collector - the run's collector.
   * @param location - the `$ref` key, or `null` when it cannot be placed.
   * @param message - what the reference is and why it does not resolve.
   */
  reportReferenceNotFound(
    collector: DiagnosticCollector,
    location: ISpecLocation | null,
    message: string,
  ): void {
    collector.add(this.build('OAS/ReferenceNotFound', DiagnosticSeverity.error, location, message));
  }

  private build(
    code: string,
    severity: DiagnosticSeverity,
    location: ISpecLocation | null,
    message: string,
  ): IDiagnostic {
    return {
      code,
      severity,
      message,
      location: { spec: location, config: null },
      target: null,
      fix: null,
    };
  }
}
