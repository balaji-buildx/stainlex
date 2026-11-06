import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createConfigModule, KeyPathService } from '@stainlex/config';
import { DiagnosticCollector, diagnosticCatalogue } from '@stainlex/diagnostics';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { afterAll, describe, expect, it } from 'vitest';

import type { IConfigKeyOrder } from '../interfaces/i-config-key-order.js';
import { ConfigKeyOrderService } from './config-key-order.service.js';

const configModule = createConfigModule(createSourcePositionsModule().yamlSourceService);
const configKeyOrderService = new ConfigKeyOrderService(new KeyPathService());
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-config-key-order-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/**
 * Loads config text and indexes its key order.
 *
 * @param configText - the config's exact contents.
 * @returns the key order.
 */
function indexText(configText: string): IConfigKeyOrder {
  const configPath = join(temporaryDirectory, 'stainless.yml');
  writeFileSync(configPath, configText);
  return configKeyOrderService.index(
    configModule.configLoaderService.load(configPath, new DiagnosticCollector(diagnosticCatalogue))
      .positions,
  );
}

describe('ConfigKeyOrderService', () => {
  it('lists children in source order, keeping an integer-like name where it is written', () => {
    const keyOrder = indexText(
      [
        'resources:',
        '  zebras: { methods: { list: get /zebras } }',
        "  '2024': { methods: { list: get /2024 } }",
        '  apples: { methods: { list: get /apples } }',
        '',
      ].join('\n'),
    );

    expect(keyOrder.listChildNames(['resources'])).toEqual(['zebras', '2024', 'apples']);
    expect(keyOrder.listChildNames(['resources', '2024', 'methods'])).toEqual(['list']);
  });

  it('reads a name that contains a dot as one key, and an unknown parent as no keys', () => {
    const keyOrder = indexText(
      [
        'environments:',
        '  eu.sandbox: https://eu.acme.example',
        '  production: https://api.acme.example',
        '',
      ].join('\n'),
    );

    expect(keyOrder.listChildNames(['environments'])).toEqual(['eu.sandbox', 'production']);
    expect(keyOrder.listChildNames(['resources'])).toEqual([]);
  });
});
