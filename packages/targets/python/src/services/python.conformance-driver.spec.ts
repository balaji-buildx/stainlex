import { join } from 'node:path';

import type { ISdkModel } from '@stainlex/sdk-model';
import { ConformanceCallShape, ToolchainKind } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, skeletonFixtureDirectory } from './python-fixture.spec-support.js';

describe('PythonConformanceDriver', () => {
  const { pythonConformanceDriver } = createTestPythonModule();
  let model: ISdkModel;

  beforeAll(async () => {
    model = await buildFixtureModel(skeletonFixtureDirectory, ['python']);
  });

  it('has no compile step, and runs the script on the python toolchain', () => {
    const fixtureRoot = join('fixture', 'root');

    expect(pythonConformanceDriver.target).toBe('python');
    expect(pythonConformanceDriver.prepareCommands()).toEqual([]);
    expect(pythonConformanceDriver.sdkDirectoryName).toBe('sdk');
    expect(pythonConformanceDriver.runVariants).toEqual(['default']);
    expect(pythonConformanceDriver.buildVariants).toEqual([{ name: 'default', targetOptions: {} }]);
    expect(pythonConformanceDriver.runCommand(fixtureRoot)).toEqual({
      command: join(fixtureRoot, 'conformance/driver.py'),
      toolchain: ToolchainKind.python,
      args: [],
    });
  });

  it('maps the neutral names to the names the skeleton writes', () => {
    expect(pythonConformanceDriver.buildNameMap(model)).toEqual({
      clientOptions: [
        { neutral: 'api_key', target: 'api_key' },
        { neutral: 'base_url', target: 'base_url' },
        { neutral: 'timeout', target: 'timeout' },
        { neutral: 'max_retries', target: 'max_retries' },
        { neutral: 'default_headers', target: 'default_headers' },
        { neutral: 'default_query', target: 'default_query' },
      ],
      requestOptions: [
        { neutral: 'headers', target: 'extra_headers' },
        { neutral: 'query', target: 'extra_query' },
        { neutral: 'body', target: 'extra_body' },
        { neutral: 'timeout', target: 'timeout' },
      ],
      methods: [
        {
          neutral: 'cards.retrieve',
          memberPath: ['cards', 'retrieve'],
          positionalArguments: ['card_id'],
          hasParamsArgument: false,
          callShape: ConformanceCallShape.request,
          hasRequestOptionsArgument: true,
          webSocketEntry: null,
          browserWebSocketEntry: null,
        },
      ],
    });
  });

  it('writes the script and the name map, sorted by path and LF only', () => {
    const files = pythonConformanceDriver.files(model);

    expect(files.map(({ path }) => path)).toEqual([
      'conformance/driver.py',
      'conformance/name-map.json',
    ]);
    expect(files.some(({ content }) => content.includes('\r'))).toBe(false);
    expect(files[0]?.content).toContain(
      'def run_driver(input_path: str, report_path: str) -> None:',
    );
  });
});
