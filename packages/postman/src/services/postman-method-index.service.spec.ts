import type {
  IMethodModel,
  IResourceModel,
  ISdkModel,
  IWebSocketMethodModel,
} from '@stainlex/sdk-model';
import { describe, expect, it } from 'vitest';

import { loadAcmeFixture } from '../../../artefacts/src/services/acme-fixture.spec-support.js';
import { PostmanMethodIndexService } from './postman-method-index.service.js';
import { PostmanRequestMatchService } from './postman-request-match.service.js';

const acme = await loadAcmeFixture();
const [acmeResource] = acme.model.resources;
const acmeMethod = acmeResource?.methods[0];
if (acmeResource === undefined || acmeMethod === undefined) {
  throw new Error('the acme fixture lost its first resource');
}

const methodTemplate: IMethodModel = acmeMethod;
const resourceTemplate: IResourceModel = acmeResource;

const service = new PostmanMethodIndexService(new PostmanRequestMatchService());

/** A method on the acme template. */
function aMethod(
  name: string,
  overrides: Partial<Pick<IMethodModel, 'isDocumented' | 'excludedTargets'>> = {},
): IMethodModel {
  return {
    ...methodTemplate,
    name,
    path: `/${name}`,
    isDocumented: true,
    excludedTargets: [],
    ...overrides,
  };
}

/** A resource on the acme template, with no sub-resources unless given. */
function aResource(name: string, overrides: Partial<IResourceModel> = {}): IResourceModel {
  return {
    ...resourceTemplate,
    name,
    methods: [],
    subresources: [],
    webSocketMethod: null,
    isDocumented: true,
    isCustom: false,
    excludedTargets: [],
    ...overrides,
  };
}

/** A model of the given resources and client methods, with typescript and python enabled. */
function aModel(
  resources: readonly IResourceModel[],
  clientMethods: readonly IMethodModel[] = [],
): ISdkModel {
  return {
    ...acme.model,
    resources,
    client: { ...acme.model.client, methods: clientMethods },
    targetPackages: [
      { target: 'typescript', packageName: 'a', registries: [] },
      { target: 'python', packageName: 'b', registries: [] },
    ],
    pythonTarget: {} as ISdkModel['pythonTarget'],
  };
}

describe('PostmanMethodIndexService', () => {
  it('drops a method with document: false', () => {
    const model = aModel([
      aResource('pets', { methods: [aMethod('get', { isDocumented: false }), aMethod('list')] }),
    ]);

    expect(service.listKeptMethods(model).map(({ methodPath }) => methodPath)).toStrictEqual([
      'pets.list',
    ]);
  });

  it('drops a method under a resource with document: false', () => {
    const model = aModel([
      aResource('pets', {
        isDocumented: false,
        methods: [aMethod('list')],
        subresources: [aResource('toys', { methods: [aMethod('list')] })],
      }),
    ]);

    expect(service.listKeptMethods(model)).toStrictEqual([]);
  });

  it('drops a method skipped for every enabled target', () => {
    const model = aModel([
      aResource('pets', {
        methods: [aMethod('list', { excludedTargets: ['typescript', 'python'] })],
      }),
    ]);

    expect(service.listKeptMethods(model)).toStrictEqual([]);
  });

  it('keeps a method skipped for one target', () => {
    const model = aModel([
      aResource('pets', { methods: [aMethod('list', { excludedTargets: ['python'] })] }),
    ]);

    expect(service.listKeptMethods(model)).toHaveLength(1);
  });

  it('keeps a method of a custom resource', () => {
    const model = aModel([aResource('pets', { isCustom: true, methods: [aMethod('list')] })]);

    expect(service.listKeptMethods(model)).toHaveLength(1);
  });

  it('lists a client method at the root', () => {
    const model = aModel(
      [
        aResource('pets', {
          methods: [aMethod('list')],
          subresources: [aResource('toys', { methods: [aMethod('get')] })],
        }),
      ],
      [aMethod('health')],
    );

    const entries = service.listKeptMethods(model);

    expect(entries.map(({ methodPath }) => methodPath)).toStrictEqual([
      'pets.list',
      'pets.toys.get',
      'health',
    ]);
    expect(entries.map(({ folderPath }) => folderPath)).toStrictEqual([
      ['pets'],
      ['pets', 'toys'],
      [],
    ]);
    expect(entries[2]?.key).toBe('GET /health');
  });

  it('raises a Note for a WebSocket method', () => {
    const webSocketMethod = { name: 'listen' } as IWebSocketMethodModel;
    const model = aModel([aResource('pets', { webSocketMethod })]);

    const [note] = service.listWebSocketDiagnostics(model);

    expect(note).toMatchObject({ code: 'Postman/MethodNotConverted', severity: 'note' });
    expect(note?.message).toContain('pets.listen');
  });
});
