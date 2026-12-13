#!/usr/bin/env node
import {
  createStainlexCore,
  CryptoRandom,
  DiffReportService,
  EnvService,
  SystemClock,
} from '@stainlex/core';
import { createDiagnosticsModule } from '@stainlex/diagnostics';

import { toCacheConformanceDirectories } from './constants/conformance-directories.constant.js';
import { CliProgramService } from './services/cli-program.service.js';
import { DiagnosticsReporterService } from './services/diagnostics-reporter.service.js';
import { ExitCodeService } from './services/exit-code.service.js';

// The `stainlex` entry point: binds the system clock and randomness, runs one command line, and
// sets the exit code. `process.exitCode` rather than `process.exit()`, so piped output is flushed
// before the process ends. The pipeline is created inside the run, so a wiring failure exits 3,
// and the process's own SIGINT and SIGTERM stop every child stainlex started (a repeat signal
// kills them all at once and exits). Conformance builds go under the cache directory, never under
// the installed package (release 0.1, D-6).
const { diagnosticJsonService } = createDiagnosticsModule();
const cliProgramService = new CliProgramService(
  () =>
    createStainlexCore({
      clock: new SystemClock(),
      random: new CryptoRandom(),
      conformanceDirectories: toCacheConformanceDirectories(
        new EnvService().resolveCacheDirectory(),
      ),
    }),
  new DiagnosticsReporterService(
    diagnosticJsonService,
    new DiffReportService(diagnosticJsonService),
  ),
  new ExitCodeService(),
  process,
);
process.exitCode = await cliProgramService.run(process.argv, process.cwd());
