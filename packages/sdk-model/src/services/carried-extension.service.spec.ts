import type { IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { UnmodelledShapeKind } from '../enums/unmodelled-shape-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/** The config: one `things` resource whose `list` and `create` methods the spec's operations bind. */
const thingsConfig = `organization: { name: acme }
environments: { production: https://api.acme.example }
resources:
  things:
    models: { thing: Thing }
    methods:
      list: get /things
      create: post /things
`;

/** The parts of the spec each test fills in. */
interface IThingsSpecParts {
  /** Lines of the `Thing` schema after `type: object`, indented six spaces. */
  thing?: string;
  /** Parameter entries of `get /things`, indented eight spaces. */
  parameters?: string;
  /** The `post /things` JSON body schema, as a flow mapping. */
  body?: string;
  /** Extra component schemas, indented four spaces. */
  schemas?: string;
}

/**
 * Writes the spec: a `Thing` model that `get /things` returns, and a `post /things` body.
 *
 * @param parts - what each test fills in.
 * @returns the spec text.
 */
function thingsSpec(parts: IThingsSpecParts): string {
  return `openapi: 3.1.0
info: { title: Things, version: 1.0.0 }
components:
  schemas:
    Thing:
      type: object
${parts.thing ?? '      properties: { id: { type: string } }\n'}${parts.schemas ?? ''}paths:
  /things:
    get:
      parameters:
${parts.parameters ?? '        - { name: limit, in: query, schema: { type: integer } }\n'}      responses:
        '200':
          description: The thing.
          content: { application/json: { schema: { $ref: '#/components/schemas/Thing' } } }
    post:
      requestBody:
        content:
          application/json:
            schema: ${parts.body ?? '{ type: object, properties: { name: { type: string } } }'}
      responses: { '204': { description: Created. } }
`;
}

/** The findings of these codes, as `[code, pointer]`. */
function findingsOf(
  diagnostics: readonly IDiagnostic[],
  codePattern: RegExp,
): Array<[string, string | undefined]> {
  return diagnostics
    .filter(({ code }) => codePattern.test(code))
    .map(({ code, location }) => [code, location.spec?.jsonPointer]);
}

/** The `things` method of this name. */
function findMethod(model: ISdkModel, name: string): IMethodModel {
  const method = model.resources[0]?.methods.find((candidate) => candidate.name === name);
  if (method === undefined) {
    throw new Error(`things.${name} was not built`);
  }
  return method;
}

describe('x-stainless-override-schema (F8)', () => {
  it('checks the extensions inside the override, and reports one beside it as misplaced', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        thing: `      properties:
        size:
          type: string
          x-stainless-terraform-configurability: computed
          x-stainless-override-schema:
            type: integer
            x-stainless-variantName: Count
`,
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^OAS\/Extension/)).toEqual([
      [
        'OAS/ExtensionMisplaced',
        '/components/schemas/Thing/properties/size/x-stainless-terraform-configurability',
      ],
      [
        'OAS/ExtensionMisplaced',
        '/components/schemas/Thing/properties/size/x-stainless-override-schema/x-stainless-variantName',
      ],
    ]);
    expect(model.models[0]?.properties[0]?.type).toMatchObject({
      primitive: PrimitiveKind.integer,
    });
  });

  it('honours an extension inside the override of a declared model as on the model itself', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        thing: `      properties: { id: { type: string } }
      x-stainless-override-schema:
        type: object
        x-stainless-go-rename-response-model: true
        properties: { id: { type: integer } }
`,
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^(?:OAS\/Extension|Config\/NotYetHonoured)/)).toEqual([]);
    expect(model.models[0]?.keepsGoParamsName).toBe(true);
  });

  it('ignores an override that is not a schema with OAS/ExtensionShapeInvalid, rather than failing', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        thing: `      properties:
        size:
          type: string
          x-stainless-override-schema: { allOf: oops }
`,
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^OAS\/Extension/)).toEqual([
      [
        'OAS/ExtensionShapeInvalid',
        '/components/schemas/Thing/properties/size/x-stainless-override-schema',
      ],
    ]);
    expect(model.models[0]?.properties[0]?.type).toMatchObject({
      primitive: PrimitiveKind.string,
    });
  });
});

describe('carried property and parameter extensions (F8)', () => {
  it('reports the pagination-property keys other than purpose as not honoured, and an unknown purpose', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        thing: `      properties:
        next:
          type: string
          x-stainless-pagination-property: { purpose: next_cursor_field, from_header: X-Next }
        page:
          type: string
          x-stainless-pagination-property: { purpose: next_page }
`,
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^(?:OAS\/Extension|Config\/NotYetHonoured)/).sort()).toEqual([
      [
        'Config/NotYetHonoured',
        '/components/schemas/Thing/properties/next/x-stainless-pagination-property/from_header',
      ],
      [
        'OAS/ExtensionShapeInvalid',
        '/components/schemas/Thing/properties/page/x-stainless-pagination-property/purpose',
      ],
    ]);
    expect(model.models[0]?.properties.map(({ paginationPurpose }) => paginationPurpose)).toEqual([
      'next_cursor_field',
      null,
    ]);
  });

  it('reads a parameter default and pagination purpose through a $ref, and applies its empty-object flag after resolving', async () => {
    const { model } = await buildInlineSdkModel(
      thingsSpec({
        parameters: `        - name: limit
          in: query
          x-stainless-useDefault: true
          schema: { $ref: '#/components/schemas/Limit' }
        - name: filter
          in: query
          x-stainless-empty-object: true
          schema: { $ref: '#/components/schemas/Filter' }
`,
        schemas: `    Limit:
      type: integer
      default: 20
      x-stainless-pagination-property: { purpose: max_per_page }
    Filter: {}
`,
      }),
      thingsConfig,
    );

    const [limit, filter] = findMethod(model, 'list').parameters;
    expect(limit).toMatchObject({
      defaultValue: 20,
      isDefaultSent: true,
      paginationPurpose: 'max_per_page',
    });
    expect(filter?.type).toMatchObject({ isEmptyObject: true });
  });

  it('records an empty-object JSON body as unmodelled, so a writer refuses it', async () => {
    const { model } = await buildInlineSdkModel(
      thingsSpec({
        body: '{ type: object, x-stainless-empty-object: true, properties: { name: { type: string } } }',
      }),
      thingsConfig,
    );

    expect(findMethod(model, 'create').unmodelledShapes).toEqual([
      { kind: UnmodelledShapeKind.jsonBodyWithoutFields, reference: null },
    ]);
  });

  it('reports Terraform extensions on an inline request-body property as not honoured', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        body: '{ type: object, properties: { name: { type: string, x-stainless-terraform-configurability: computed } } }',
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^Config\/NotYetHonoured$/)).toEqual([
      [
        'Config/NotYetHonoured',
        '/paths/~1things/post/requestBody/content/application~1json/schema/properties/name',
      ],
    ]);
  });

  it('reports x-stainless-empty-object on a typed schema that is not an object', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        thing: `      properties:
        id: { type: string, x-stainless-empty-object: true }
`,
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^OAS\/Extension/)).toEqual([
      [
        'OAS/ExtensionShapeInvalid',
        '/components/schemas/Thing/properties/id/x-stainless-empty-object',
      ],
    ]);
  });

  it('reports an x-stainless-naming category that is not a name', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      thingsSpec({
        thing: `      properties: { id: { type: string } }
      x-stainless-naming: { go: { '7': Seven, type_name: GoThing } }
`,
      }),
      thingsConfig,
    );

    expect(findingsOf(diagnostics, /^OAS\/Extension/)).toEqual([
      ['OAS/ExtensionShapeInvalid', '/components/schemas/Thing/x-stainless-naming/go/7'],
    ]);
    expect(model.models[0]?.namingOverrides).toEqual([
      { target: 'go', category: 'type_name', name: 'GoThing' },
    ]);
  });
});
