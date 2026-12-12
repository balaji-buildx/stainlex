import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { YamlSourceService } from '@stainlex/source-positions';

import { createCheckFileLoader } from '../check-file-loader.wiring.js';
import { AjvCompilingValidatorSource } from './ajv-compiling.validator-source.js';
import type { CheckFileLoaderService } from './check-file-loader.service.js';
import { NodeMonitorFileSource } from './node.monitor-file-source.js';

/** Builds the loader the way `monitor.module.ts` wires it. */
export const buildCheckFileLoader = (): CheckFileLoaderService =>
  createCheckFileLoader(
    new YamlSourceService(),
    new NodeMonitorFileSource(),
    new AjvCompilingValidatorSource(),
  );

/**
 * Writes files into a new temporary directory.
 *
 * @param files - file text by name, relative to the directory.
 * @returns the directory.
 */
export const writeMonitorDirectory = (files: Readonly<Record<string, string>>): string => {
  const directory = mkdtempSync(join(tmpdir(), 'stainlex-monitor-'));
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(directory, name)), { recursive: true });
    writeFileSync(join(directory, name), text);
  }
  return directory;
};
