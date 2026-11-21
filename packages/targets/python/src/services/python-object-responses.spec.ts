import {
  type IMethodModel,
  type IModelTypeReference,
  ModelNamingService,
  type ISdkModel,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { findResponseClassName } from '../constants/method-responses.constant.js';
import type { IPythonResourceLocation } from '../interfaces/i-python-resource-location.js';
import { oneBusAwaySurface } from '../test-support/python-surface-fixtures.spec-support.js';
import {
  buildSurfaceModel,
  listPinnedFiles,
  readPinnedFile,
} from '../test-support/python-surface.spec-support.js';
import { PythonApiMdLineService } from './python-api-md-line.service.js';
import {
  createTestPythonModule,
  createTestResourceFileService,
  createTestTypesServices,
  formatPythonSource,
  formatTypeModule,
  toModelReference,
} from './python-fixture.spec-support.js';
import { PythonLayoutService } from './python-layout.service.js';
import { PythonNamingService } from './python-naming.service.js';

const { modelFileService, pythonLayoutService } = createTestTypesServices();
const resourceFileService = createTestResourceFileService();
const pythonNamingService = new PythonNamingService(new ModelNamingService());
const apiMdLineService = new PythonApiMdLineService(
  new PythonLayoutService(pythonNamingService),
  pythonNamingService,
);

/**
 * Finds a written resource of a model by its config name.
 *
 * @param model - the SDK model.
 * @param name - the resource's config name.
 * @returns where the resource is written.
 */
function requireLocation(model: ISdkModel, name: string): IPythonResourceLocation {
  const location = pythonLayoutService
    .listWrittenResources(model)
    .find(({ resource }) => resource.name === name);
  if (location === undefined) {
    throw new Error(`no resource ${name}`);
  }
  return location;
}

/**
 * Finds the first method of a written resource.
 *
 * @param model - the SDK model.
 * @param name - the resource's config name.
 * @returns the method.
 */
function requireMethod(model: ISdkModel, name: string): IMethodModel {
  const [method] = requireLocation(model, name).resource.methods;
  if (method === undefined) {
    throw new Error(`resource ${name} has no method`);
  }
  return method;
}

/**
 * A method whose inline-object response composes other models.
 *
 * @param method - a method with an inline-object response.
 * @param composedModels - the models the response composes.
 * @returns the changed method.
 */
function withComposedModels(
  method: IMethodModel,
  composedModels: readonly IModelTypeReference[],
): IMethodModel {
  const { responseType } = method;
  if (responseType?.kind !== TypeReferenceKind.object) {
    throw new Error(`${method.name} returns an inline object`);
  }
  return { ...method, responseType: { ...responseType, composedModels } };
}

/**
 * Describes why writing something is refused.
 *
 * @param write - writes it.
 * @returns `<subject>: <reason>`, or `written`.
 */
function describeRefusal(write: () => unknown): string {
  try {
    write();
    return 'written';
  } catch (error) {
    if (error instanceof UnwritableSdkModelException) {
      return `${error.subject}: ${error.reason}`;
    }
    throw error;
  }
}

/**
 * Lists a module's statements as the comparison reads them: no header comment, no blank line and
 * no docstring (the writer writes none yet), each line trimmed of its trailing spaces.
 *
 * @param source - the module's source.
 * @returns the lines.
 */
function listStatementLines(source: string): string[] {
  const statements: string[] = [];
  let isInDocstring = false;
  for (const line of source.split('\n')) {
    const trimmed = line.trim();
    const quoteCount = trimmed.split('"""').length - 1;
    if (isInDocstring || quoteCount > 0) {
      isInDocstring = quoteCount === 1 ? !isInDocstring : isInDocstring;
      continue;
    }
    if (trimmed !== '' && !trimmed.startsWith('#')) {
      statements.push(line.trimEnd());
    }
  }
  return statements;
}

/**
 * Rewrites the acronyms of a pinned line's class names as stainlex cases them (`StopIDs` is
 * `StopIds`, `NearbyStopID` is `NearbyStopId`): an acronym naming gap of every type name, not of
 * this task (`f22-python-surface.md`, task 477).
 *
 * @param line - a pinned line.
 * @returns the line, its capitalised names' acronyms cased.
 */
function toStainlexAcronyms(line: string): string {
  return line.replace(/\b[A-Z][A-Za-z]*\b/g, (name) =>
    name.replace(/([a-z])ID(?=s?(?:[A-Z]|$))/g, '$1Id'),
  );
}

/**
 * Lists every written O method whose response is an inline object, with its resource's location.
 *
 * @param model - the O SDK model.
 * @returns each method and where its resource is written.
 */
function listObjectResponseMethods(
  model: ISdkModel,
): Array<{ location: IPythonResourceLocation; method: IMethodModel }> {
  return pythonLayoutService.listWrittenResources(model).flatMap((location) =>
    pythonLayoutService
      .listWrittenMethods(location.resource.methods)
      .filter(({ responseType }) => responseType?.kind === TypeReferenceKind.object)
      .map((method) => ({ location, method })),
  );
}

describe('responses that are not declared models, as O writes them (M5a task 477)', () => {
  let oneBusAway: ISdkModel;

  beforeAll(async () => {
    oneBusAway = await buildSurfaceModel(oneBusAwaySurface, false);
  });

  /*
   * Lines are compared as sets: O orders the fields of a class (and so its nested classes) its own
   * way, which stainlex does not yet (an ordering gap with no owner, `f22-python-surface.md`). The
   * cited module, whose fields need no reordering, is compared line by line.
   */
  it('writes each of the 28 inline-object responses (the 26 refused before, and the two of the date-format methods) as the pinned module: the class extending the composed model, its nested classes and __all__ (O types/current_time_retrieve_response.py:3-27@b90fe1f)', async () => {
    const modelsByName = modelFileService.mapModelsByName(oneBusAway);
    const pinnedPaths = new Set(listPinnedFiles(oneBusAwaySurface));
    const methods = listObjectResponseMethods(oneBusAway);
    const compared = await Promise.all(
      methods.map(async ({ location, method }) => {
        const module = modelFileService.buildResponseModule(
          method,
          location.typesDirectory,
          modelsByName,
        );
        const path = `${module?.modulePath.join('/') ?? 'none'}.py`;
        const pinned = pinnedPaths.has(path)
          ? listStatementLines(readPinnedFile(oneBusAwaySurface, path))
          : [];
        const written = module === null ? [] : listStatementLines(await formatTypeModule(module));
        return { path, written, pinned };
      }),
    );

    expect(methods.length).toBe(28);
    const differences = compared.flatMap(({ path, written, pinned }) => {
      const writtenSet = [...written].sort();
      const pinnedSet = pinned.map(toStainlexAcronyms).sort();
      return [
        ...writtenSet
          .filter((line) => !pinnedSet.includes(line))
          .map((line) => `${path} + ${line}`),
        ...pinnedSet
          .filter((line) => !writtenSet.includes(line))
          .map((line) => `${path} - ${line}`),
      ];
    });

    expect(differences).toEqual([]);
    const currentTime = compared.find(
      ({ path }) => path === 'types/current_time_retrieve_response.py',
    );
    expect(currentTime?.written).toEqual(currentTime?.pinned);
  });

  it('returns the class and passes it as cast_to, imported from its module (O resources/current_time.py:17,51,58@b90fe1f)', async () => {
    const location = requireLocation(oneBusAway, 'current_time');
    const file = resourceFileService.buildResourceFile(
      oneBusAway,
      location,
      modelFileService.mapModelsByName(oneBusAway),
    );
    const written = (await formatPythonSource(file)).split('\n').map((line) => line.trim());
    const pinned = readPinnedFile(oneBusAwaySurface, 'resources/current_time.py').split('\n');

    expect(written).toEqual(
      expect.arrayContaining([17, 51, 58].map((line) => pinned[line - 1]?.trim())),
    );
  });

  it('links the class in api.md (O api.md:65@b90fe1f)', () => {
    const method = requireMethod(oneBusAway, 'current_time');
    const pinned = readPinnedFile(oneBusAwaySurface, '../../api.md').split('\n');

    expect(
      apiMdLineService.renderMethodLine(
        method,
        {
          clientPath: 'client.current_time',
          filePath: 'src/onebusaway/resources/current_time.py',
        },
        oneBusAway,
      ),
    ).toBe(pinned[64]);
  });

  it('extends BaseModel when the object composes no model (A types/beta/skill_create_response.py:10@40155da)', async () => {
    const method = requireMethod(oneBusAway, 'current_time');
    const module = modelFileService.buildResponseModule(
      withComposedModels(method, []),
      ['types'],
      modelFileService.mapModelsByName(oneBusAway),
    );
    if (module === null) {
      throw new Error('the response is written as a class');
    }

    expect(await formatTypeModule(module)).toContain(
      'class CurrentTimeRetrieveResponse(BaseModel):\n    data: CurrentTimeRetrieveResponseData\n',
    );
  });

  it('refuses a declared model whose module a response class is written in', () => {
    const [references] = oneBusAway.models;
    if (references === undefined) {
      throw new Error('O declares References');
    }
    const colliding: ISdkModel = {
      ...oneBusAway,
      models: [
        ...oneBusAway.models,
        { ...references, name: 'CurrentTimeRetrieveResponse', resourcePath: ['current_time'] },
      ],
    };

    expect(
      createTestPythonModule()
        .pythonWriter.inspect(colliding)
        .shapes.map(({ description }) => description),
    ).toContain('model CurrentTimeRetrieveResponse: a module name a method response has');
  });

  it('refuses what no pinned SDK shows: two composed models, and a composed model that is no object model', () => {
    const method = requireMethod(oneBusAway, 'current_time');
    const modelsByName = modelFileService.mapModelsByName(oneBusAway);
    const wrapper = modelsByName.get('ResponseWrapper');
    if (wrapper === undefined) {
      throw new Error('O declares ResponseWrapper');
    }
    const aliasModels = new Map([
      ...modelsByName,
      ['Code', { ...wrapper, name: 'Code', nonObjectType: toModelReference('ResponseWrapper') }],
    ]);
    const twice = withComposedModels(method, [
      toModelReference('ResponseWrapper'),
      toModelReference('References'),
    ]);

    expect(findResponseClassName(twice)).toBeNull();
    expect(
      describeRefusal(() =>
        modelFileService.buildResponseModule(
          withComposedModels(method, [toModelReference('Code')]),
          ['types'],
          aliasModels,
        ),
      ),
    ).toBe('method retrieve: a response composing Code, which is no written object model');
  });
});
