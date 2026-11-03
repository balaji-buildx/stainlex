import { describe, expect, it } from 'vitest';

import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { QueryEncoding } from '../enums/query-encoding.enum.js';
import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

/** The pointer of the first parameter of `get /items`. */
const firstParameterPointer = '/paths/~1items/get/parameters/0';

/** An array query parameter with no style. */
const arrayParameter = '{ name: ids, in: query, schema: { type: array, items: { type: string } } }';

/** An object query parameter with no style. */
const objectParameter =
  '{ name: metadata, in: query, schema: { type: object, additionalProperties: { type: string } } }';

/**
 * Builds a spec with one `get /items` that takes the given parameters (YAML flow mappings) and a
 * config that binds it, with any extra top-level config lines.
 */
function buildItems(
  parameterLines: readonly string[],
  extraConfigLines: readonly string[] = [],
): Promise<IInlineBuild> {
  const specYaml = [
    'openapi: 3.0.3',
    'info: { title: Items API, version: 1.0.0 }',
    'paths:',
    '  /items:',
    '    get:',
    '      parameters:',
    ...parameterLines.map((line) => `        - ${line}`),
    "      responses: { '204': { description: ok } }",
  ].join('\n');
  const configYaml = [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    ...extraConfigLines,
    'resources:',
    '  items:',
    '    methods:',
    '      list: get /items',
    '',
  ].join('\n');
  return buildInlineSdkModel(specYaml, configYaml);
}

/** Lists each `Parameter/StyleNotHonoured` finding as severity, spec pointer and message. */
function listStyleFindings(build: IInlineBuild): Array<[string, string | undefined, string]> {
  return build.diagnostics
    .filter(({ code }) => code === 'Parameter/StyleNotHonoured')
    .map(({ severity, location, message }) => [severity, location.spec?.jsonPointer, message]);
}

/** Lists the spec pointer of each `Parameter/StyleNotHonoured` finding. */
function listStylePointers(build: IInlineBuild): Array<string | undefined> {
  return listStyleFindings(build).map(([, pointer]) => pointer);
}

/** Lists each parameter's wire name and query encoding. */
function listEncodings(build: IInlineBuild): Array<[string, QueryEncoding | null]> {
  const method = build.model.resources[0]?.methods[0];
  return (method?.parameters ?? []).map(({ wireName, queryEncoding }) => [wireName, queryEncoding]);
}

describe('query style and explode (F19, D41)', () => {
  it('an array with no style is comma encoded and raises nothing', async () => {
    const build = await buildItems([arrayParameter]);

    expect(listEncodings(build)).toEqual([['ids', QueryEncoding.comma]]);
    expect(listStyleFindings(build)).toEqual([]);
  });

  it('an object with no style is bracket encoded and raises nothing', async () => {
    const build = await buildItems([objectParameter]);

    expect(listEncodings(build)).toEqual([['metadata', QueryEncoding.brackets]]);
    expect(listStyleFindings(build)).toEqual([]);
  });

  it('deepObject with explode true on an object is honoured as brackets', async () => {
    const build = await buildItems([
      '{ name: metadata, in: query, style: deepObject, explode: true, schema: { type: object, additionalProperties: { type: string } } }',
    ]);

    expect(listEncodings(build)).toEqual([['metadata', QueryEncoding.brackets]]);
    expect(listStyleFindings(build)).toEqual([]);
  });

  it('form with explode false on an array is honoured as comma', async () => {
    const build = await buildItems([
      '{ name: ids, in: query, style: form, explode: false, schema: { type: array, items: { type: string } } }',
    ]);

    expect(listEncodings(build)).toEqual([['ids', QueryEncoding.comma]]);
    expect(listStyleFindings(build)).toEqual([]);
  });

  it('form with explode true on an array raises Parameter/StyleNotHonoured at explode', async () => {
    const build = await buildItems([
      '{ name: ids, in: query, style: form, explode: true, schema: { type: array, items: { type: string } } }',
    ]);

    expect(listStyleFindings(build)).toEqual([
      [
        'warning',
        `${firstParameterPointer}/explode`,
        "The query parameter 'ids' is written style: form, explode: true, which is not honoured: the array is sent comma separated (ids=a,b).",
      ],
    ]);
    expect(listEncodings(build)).toEqual([['ids', QueryEncoding.comma]]);
  });

  it('pipeDelimited raises Parameter/StyleNotHonoured at style', async () => {
    const build = await buildItems([
      '{ name: ids, in: query, style: pipeDelimited, schema: { type: array, items: { type: string } } }',
    ]);

    expect(listStylePointers(build)).toEqual([`${firstParameterPointer}/style`]);
  });

  it('deepObject on an array raises Parameter/StyleNotHonoured at style', async () => {
    const build = await buildItems([
      '{ name: ids, in: query, style: deepObject, explode: true, schema: { type: array, items: { type: string } } }',
    ]);

    expect(listStylePointers(build)).toEqual([`${firstParameterPointer}/style`]);
  });

  it('allowReserved raises Parameter/StyleNotHonoured at allowReserved', async () => {
    const build = await buildItems([
      '{ name: q, in: query, allowReserved: true, schema: { type: string } }',
    ]);

    expect(listStylePointers(build)).toEqual([`${firstParameterPointer}/allowReserved`]);
  });

  it('a header style other than simple raises Parameter/StyleNotHonoured; simple does not', async () => {
    const build = await buildItems([
      '{ name: x-trace, in: header, style: simple, schema: { type: string } }',
      '{ name: x-list, in: header, style: matrix, schema: { type: string } }',
    ]);

    expect(listStylePointers(build)).toEqual(['/paths/~1items/get/parameters/1/style']);
  });

  it('a query parameter has an encoding and a header has none', async () => {
    const build = await buildItems([
      arrayParameter,
      '{ name: x-trace, in: header, schema: { type: string } }',
    ]);
    const locations = build.model.resources[0]?.methods[0]?.parameters.map(
      ({ location }) => location,
    );

    expect(locations).toEqual([ParameterLocation.query, ParameterLocation.header]);
    expect(listEncodings(build)).toEqual([
      ['ids', QueryEncoding.comma],
      ['x-trace', null],
    ]);
  });
});

describe('query_settings (F19, ruling R22)', () => {
  /** Lists each `Config/NotYetHonoured` finding about `query_settings` as severity and key path. */
  function listQuerySettingFindings(build: IInlineBuild): Array<[string, string | undefined]> {
    return build.diagnostics
      .filter(
        ({ code, location }) =>
          code === 'Config/NotYetHonoured' &&
          location.config?.keyPath.startsWith('query_settings') === true,
      )
      .map(({ severity, location }) => [severity, location.config?.keyPath]);
  }

  it('honours array_format comma and nested_format brackets, the defaults', async () => {
    const build = await buildItems(
      [arrayParameter],
      ['query_settings:', '  array_format: comma', '  nested_format: brackets'],
    );

    expect(listQuerySettingFindings(build)).toEqual([]);
    expect(listEncodings(build)).toEqual([['ids', QueryEncoding.comma]]);
  });

  it('refuses array_format repeat and nested_format dots, naming each key', async () => {
    const build = await buildItems(
      [arrayParameter],
      ['query_settings:', '  array_format: repeat', '  nested_format: dots'],
    );

    expect(listQuerySettingFindings(build)).toEqual([
      ['error', 'query_settings.array_format'],
      ['error', 'query_settings.nested_format'],
    ]);
  });
});
