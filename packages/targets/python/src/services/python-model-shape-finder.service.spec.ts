import { describe, expect, it } from 'vitest';

import { buildConformanceFixtureModel } from '../../test/fixture-model.js';
import { createTestPythonModule, withPythonPackage } from './python-fixture.spec-support.js';

describe('PythonModelShapeFinder', () => {
  it('refuses a model whose module a response alias is written in, and nothing else of auth (task 436)', async () => {
    const auth = withPythonPackage(await buildConformanceFixtureModel('auth'), 'acme');
    const [record] = auth.models;
    if (record === undefined) {
      throw new Error('auth declares Record');
    }
    const colliding = {
      ...auth,
      models: [...auth.models, { ...record, name: 'RecordListResponse' }],
    };

    expect(createTestPythonModule().pythonWriter.inspect(auth).shapes).toEqual([]);
    expect(
      createTestPythonModule()
        .pythonWriter.inspect(colliding)
        .shapes.map(({ description }) => description),
    ).toEqual(['model RecordListResponse: a module name a method response has']);
  });
});
