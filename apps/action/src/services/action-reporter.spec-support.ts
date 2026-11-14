import { createDiagnosticsModule } from '@stainlex/diagnostics';

import { ActionReporterService } from './action-reporter.service.js';

/** A reporter that keeps what it would print. */
export class CapturingActionReporter extends ActionReporterService {
  stdout = '';

  stderr = '';

  constructor() {
    super(createDiagnosticsModule().diagnosticJsonService);
  }

  override writeOut(text: string): void {
    this.stdout += text;
  }

  override writeErr(text: string): void {
    this.stderr += text;
  }
}
