import {
  type IMethodModel,
  type IParameterModel,
  type IPropertyModel,
  type ISdkModel,
  ModelWireUse,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IPythonResourceLocation } from '../interfaces/i-python-resource-location.js';
import { oneBusAwaySurface } from '../test-support/python-surface-fixtures.spec-support.js';
import { buildSurfaceModel, readPinnedFile } from '../test-support/python-surface.spec-support.js';
import {
  createTestResourceFileService,
  createTestTypesServices,
  formatPythonSource,
  formatTypeModule,
} from './python-fixture.spec-support.js';

const resourceFileService = createTestResourceFileService();
const { modelFileService, paramsFileService, pythonLayoutService } = createTestTypesServices();

/**
 * Reads lines of a pinned O file, trimmed.
 *
 * @param path - the file below `src/onebusaway/`.
 * @param lines - the 1-based line numbers.
 * @returns the lines.
 */
function readPinnedLines(path: string, lines: readonly number[]): string[] {
  const pinned = readPinnedFile(oneBusAwaySurface, path).split('\n');
  return lines.map((line) => pinned[line - 1]?.trim() ?? '');
}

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
 * Finds a method's parameter by its wire name.
 *
 * @param method - the method.
 * @param wireName - the parameter's wire name.
 * @returns the parameter.
 */
function requireParameter(method: IMethodModel, wireName: string): IParameterModel {
  const parameter = method.parameters.find((candidate) => candidate.wireName === wireName);
  if (parameter === undefined) {
    throw new Error(`${method.name} has no parameter ${wireName}`);
  }
  return parameter;
}

/**
 * Reads the first property of O's `ResponseWrapper`, a template for a property of another type.
 *
 * @param model - the O SDK model.
 * @returns the property.
 */
function requireTextProperty(model: ISdkModel): IPropertyModel {
  const [text] = modelFileService.mapModelsByName(model).get('ResponseWrapper')?.properties ?? [];
  if (text === undefined) {
    throw new Error('O declares ResponseWrapper with properties');
  }
  return text;
}

describe('date-format parameters, as O writes them (M5a task 477)', () => {
  let oneBusAway: ISdkModel;

  beforeAll(async () => {
    oneBusAway = await buildSurfaceModel(oneBusAwaySurface, false);
  });

  it.each(['schedule_for_stop', 'schedule_for_route'])(
    'types the %s params field as a string or a datetime.date sent in ISO 8601, importing the datetime module (O types/schedule_for_stop_retrieve_params.py:5-9,15@b90fe1f)',
    async (name) => {
      const module = paramsFileService.buildParamsModule(
        requireMethod(oneBusAway, name),
        ['types'],
        modelFileService.mapModelsByName(oneBusAway),
      );
      const written = (await formatTypeModule(module)).split('\n').map((line) => line.trim());

      expect(written).toEqual(
        expect.arrayContaining(
          readPinnedLines(`types/${name}_retrieve_params.py`, [5, 6, 7, 9, 15]),
        ),
      );
    },
  );

  it.each(['schedule_for_stop', 'schedule_for_route'])(
    'types the %s argument as a string or a date, importing date from datetime (O resources/schedule_for_stop.py:5-6,51@b90fe1f)',
    async (name) => {
      const file = resourceFileService.buildResourceFile(
        oneBusAway,
        requireLocation(oneBusAway, name),
        modelFileService.mapModelsByName(oneBusAway),
      );
      const written = (await formatPythonSource(file)).split('\n').map((line) => line.trim());

      expect(written).toEqual(
        expect.arrayContaining(readPinnedLines(`resources/${name}.py`, [5, 6, 51])),
      );
    },
  );

  it('refuses a date in a declared model, on its params twin too (UNCONFIRMED: no pinned SDK shows a date in a model)', () => {
    const method = requireMethod(oneBusAway, 'schedule_for_stop');
    const date = requireParameter(method, 'date');
    const modelsByName = modelFileService.mapModelsByName(oneBusAway);
    const wrapper = modelsByName.get('ResponseWrapper');
    const [text] = wrapper?.properties ?? [];
    if (wrapper === undefined || text === undefined) {
      throw new Error('O declares ResponseWrapper with properties');
    }
    const dated = {
      ...wrapper,
      wireUse: ModelWireUse.request,
      properties: [{ ...text, wireName: 'date', type: date.type }],
    };
    let reason = 'written';
    try {
      modelFileService.buildModelModule(dated, modelsByName, PythonTypeSide.params);
    } catch (error) {
      reason = error instanceof UnwritableSdkModelException ? error.reason : String(error);
    }

    expect(reason).toBe('a string of the date format');
  });

  it.each(['an inline object', 'a map'])(
    'refuses a date inside %s param, as on a declared model params twin (UNCONFIRMED: no pinned SDK shows a date below a top-level field)',
    (shape) => {
      const method = requireMethod(oneBusAway, 'schedule_for_stop');
      const date = requireParameter(method, 'date');
      const day = { ...requireTextProperty(oneBusAway), wireName: 'day', type: date.type };
      const isMap = shape === 'a map';
      const holder: IParameterModel = {
        ...date,
        type: {
          kind: TypeReferenceKind.object,
          properties: isMap ? [] : [day],
          additionalProperties: isMap ? date.type : null,
          isClosed: false,
          composedModels: [],
          unmergedTypes: [],
          objectConstraints: null,
          isNullable: false,
          isEmptyObject: false,
          nestedName: { parentNames: ['ScheduleForStopRetrieveParams'], name: 'date' },
          hasArraySuffix: false,
          namingOverrides: [],
        },
      };
      const parameters = method.parameters.map((parameter) =>
        parameter === date ? holder : parameter,
      );
      let reason = 'written';
      try {
        paramsFileService.buildParamsModule(
          { ...method, parameters },
          ['types'],
          modelFileService.mapModelsByName(oneBusAway),
        );
      } catch (error) {
        reason = error instanceof UnwritableSdkModelException ? error.reason : String(error);
      }

      expect(reason).toBe('a string of the date format');
    },
  );

  it('refuses a date beside a date-time in one params module, where the datetime class would shadow the module (UNCONFIRMED: no pinned module has both)', () => {
    const method = requireMethod(oneBusAway, 'schedule_for_stop');
    const date = requireParameter(method, 'date');
    if (date.type.kind !== TypeReferenceKind.primitive) {
      throw new Error('date is a string');
    }
    const time: IParameterModel = {
      ...date,
      name: 'time',
      wireName: 'time',
      type: { ...date.type, format: 'date-time' },
    };
    let reason = 'written';
    try {
      paramsFileService.buildParamsModule(
        { ...method, parameters: [...method.parameters, time] },
        ['types'],
        modelFileService.mapModelsByName(oneBusAway),
      );
    } catch (error) {
      reason = error instanceof UnwritableSdkModelException ? error.reason : String(error);
    }

    expect(reason).toBe(
      'the datetime module beside the name datetime imported from datetime, which no pinned SDK shows',
    );
  });
});
