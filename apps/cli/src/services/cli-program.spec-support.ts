import { EventEmitter } from 'node:events';

import { createDiagnosticsModule } from '@stainlex/diagnostics';

import type { IHostProcess } from '../interfaces/i-host-process.js';
import { DiagnosticsReporterService } from './diagnostics-reporter.service.js';

/** The Node process as the CLI sees it, minus the real exit: exit codes are recorded instead. */
export class FakeHostProcess extends EventEmitter implements IHostProcess {
  readonly exitCodes: number[] = [];

  exit(code: number): void {
    this.exitCodes.push(code);
  }
}

/** A reporter that keeps what it would print, so a spec can read it. */
export class CapturingReporter extends DiagnosticsReporterService {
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
