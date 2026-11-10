import { describe, expect, it, vi } from 'vitest';

import { ArrayFormat } from '../enums/array-format.enum.js';
import { NestedFormat } from '../enums/nested-format.enum.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

vi.mock('../constants/target-query-defaults.constant.js', () => ({
  targetQueryDefaults: [
    { target: 'alpha', arrayFormat: 'repeat', nestedFormat: 'dots' },
    { target: 'beta', arrayFormat: 'repeat' },
  ],
}));

const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '',
].join('\n');

/**
 * Builds the SDK model of a config with the given `query_settings` lines.
 *
 * @param queryLines - the `query_settings` entries, each indented two spaces; none writes no section.
 * @returns the model and every finding.
 */
function buildWith(queryLines: readonly string[]): Promise<IInlineBuild> {
  const configYaml = [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    ...(queryLines.length === 0 ? [] : ['query_settings:', ...queryLines]),
    'targets:',
    '  typescript: { package_name: acme }',
    'resources:',
    '  cards:',
    '    methods:',
    '      list: get /cards',
    '',
  ].join('\n');
  return buildInlineSdkModel(specYaml, configYaml);
}

describe('the per-target query default map (task 320)', () => {
  it('lists each target default when query_settings sets nothing', async () => {
    const { model } = await buildWith([]);

    expect(model.querySettings.targetDefaults).toEqual([
      { target: 'alpha', arrayFormat: ArrayFormat.repeat, nestedFormat: NestedFormat.dots },
      { target: 'beta', arrayFormat: ArrayFormat.repeat, nestedFormat: undefined },
    ]);
  });

  it('drops the format the config sets, for every target, and a target left with none', async () => {
    const { model } = await buildWith(['  array_format: comma']);

    expect(model.querySettings.targetDefaults).toEqual([
      { target: 'alpha', nestedFormat: NestedFormat.dots },
    ]);
  });
});
