import type { IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { ArrayFormat } from '../enums/array-format.enum.js';
import { ParameterLocation } from '../enums/parameter-location.enum.js';
import { PrimitiveKind } from '../enums/primitive-kind.enum.js';
import { RequestEncoding } from '../enums/request-encoding.enum.js';
import { ResponseKind } from '../enums/response-kind.enum.js';
import { TypeReferenceKind } from '../enums/type-reference-kind.enum.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * A spec of uploads, binary and text bodies, and non-JSON responses (F15): every body the request
 * encodings and response kinds read.
 */
const filesSpec = `openapi: 3.1.0
info: { title: Files, version: 1.0.0 }
components:
  schemas:
    Meta: { type: object, properties: { thumb: { type: string, format: binary }, label: { type: string } } }
paths:
  /files:
    post:
      requestBody:
        required: true
        content:
          multipart/form-data:
            schema:
              type: object
              required: [file]
              properties:
                file: { type: string, format: binary }
                image: { type: string, contentMediaType: image/png }
                attachments: { type: array, items: { type: string, format: binary } }
                purpose: { type: string }
                meta: { $ref: '#/components/schemas/Meta' }
      responses: { '200': { description: ok, content: { application/json: { schema: { type: object, properties: { id: { type: string }, meta: { $ref: '#/components/schemas/Meta' } } } } } } }
  /files/raw:
    put:
      requestBody:
        required: true
        content: { application/octet-stream: { schema: { type: string, format: binary } } }
      responses: { '204': { description: ok } }
  /files/optional:
    put:
      requestBody:
        content: { application/pdf: { schema: { type: string, format: binary } } }
      responses: { '204': { description: ok } }
  /files/list:
    post:
      requestBody:
        content: { multipart/form-data: { schema: { type: array, items: { type: string } } } }
      responses: { '204': { description: ok } }
  /files/export:
    get:
      responses: { '200': { description: ok, content: { text/csv: { schema: { type: object, properties: { a: { type: string } } } } } } }
  /files/events:
    get:
      responses: { '200': { description: ok, content: { text/event-stream: { schema: { type: string } } } } }
  /files/choice:
    post:
      requestBody:
        content:
          application/json:
            x-stainless-only: [python]
            schema: { type: object, properties: { name: { type: string } } }
          multipart/form-data:
            schema: { type: object, properties: { name: { type: string } } }
      responses: { '204': { description: ok } }
`;

/** The config binding every operation of the spec to a `files` method. */
const filesConfig = `organization: { name: acme }
environments: { production: https://api.acme.example }
resources:
  files:
    methods:
      upload: post /files
      put_raw: put /files/raw
      put_optional: put /files/optional
      upload_list: post /files/list
      export: get /files/export
      events: get /files/events
      choose: post /files/choice
`;

/** The `files` method of this name, or `undefined` when it was left out. */
function findMethod(model: ISdkModel, name: string): IMethodModel | undefined {
  return model.resources[0]?.methods.find((candidate) => candidate.name === name);
}

/** The `files` method of this name, which must have been built. */
function requireMethod(model: ISdkModel, name: string): IMethodModel {
  const method = findMethod(model, name);
  if (method === undefined) {
    throw new Error(`files.${name} was not built`);
  }
  return method;
}

/** The findings of one code. */
function findingsOf(diagnostics: readonly IDiagnostic[], code: string): IDiagnostic[] {
  return diagnostics.filter((diagnostic) => diagnostic.code === code);
}

describe('file uploads, request encodings and response kinds (F15)', () => {
  it('a format: binary property in multipart is PrimitiveKind.file', async () => {
    const { model } = await buildInlineSdkModel(filesSpec, filesConfig);
    const upload = requireMethod(model, 'upload');
    const file = upload.parameters.find(({ name }) => name === 'file');
    const attachments = upload.parameters.find(({ name }) => name === 'attachments');

    expect(upload.requestEncoding).toBe(RequestEncoding.multipart);
    expect(file).toMatchObject({
      location: ParameterLocation.body,
      isRequired: true,
      isPositional: false,
      type: { kind: TypeReferenceKind.primitive, primitive: PrimitiveKind.file },
    });
    expect(attachments?.type).toMatchObject({
      kind: TypeReferenceKind.array,
      items: { kind: TypeReferenceKind.primitive, primitive: PrimitiveKind.file },
    });
    expect(upload.parameters.find(({ name }) => name === 'purpose')?.type).toMatchObject({
      primitive: PrimitiveKind.string,
    });
    expect(upload.responseKind).toBe(ResponseKind.json);
  });

  it('a $ref in a multipart body is expanded there with its file, and its JSON use keeps a string', async () => {
    const { model } = await buildInlineSdkModel(
      filesSpec,
      `${filesConfig}edition: 2026-05-06
`,
    );
    const meta = requireMethod(model, 'upload').parameters.find(({ name }) => name === 'meta');
    const sharedMeta = model.models.find(({ name }) => name === 'Meta');

    expect(meta?.type).toMatchObject({
      kind: TypeReferenceKind.object,
      properties: [
        { wireName: 'thumb', type: { primitive: PrimitiveKind.file } },
        { wireName: 'label' },
      ],
    });
    expect(sharedMeta?.properties.find(({ wireName }) => wireName === 'thumb')?.type).toMatchObject(
      {
        primitive: PrimitiveKind.string,
      },
    );
  });

  it('a 3.1 contentMediaType string is a file', async () => {
    const { model } = await buildInlineSdkModel(filesSpec, filesConfig);
    const image = requireMethod(model, 'upload').parameters.find(({ name }) => name === 'image');

    expect(image?.type).toMatchObject({ primitive: PrimitiveKind.file });
  });

  it('octet-stream gives requestEncoding binary and one required file body parameter', async () => {
    const { model } = await buildInlineSdkModel(filesSpec, filesConfig);
    const putRaw = requireMethod(model, 'put_raw');

    expect(putRaw.requestEncoding).toBe(RequestEncoding.binary);
    expect(putRaw.requestMediaType).toBe('application/octet-stream');
    expect(putRaw.bodyParameterName).toBe('body');
    expect(putRaw.parameters).toMatchObject([
      {
        name: 'body',
        location: ParameterLocation.body,
        isRequired: true,
        isPositional: true,
        type: { kind: TypeReferenceKind.primitive, primitive: PrimitiveKind.file },
      },
    ]);
    expect(putRaw.responseKind).toBe(ResponseKind.none);
    expect(putRaw.unmodelledShapes).toEqual([]);
  });

  it('an optional binary body raises Method/OptionalBinaryRequestBody and is required', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(filesSpec, filesConfig);
    const putOptional = requireMethod(model, 'put_optional');

    expect(putOptional.requestEncoding).toBe(RequestEncoding.binary);
    expect(putOptional.parameters[0]?.isRequired).toBe(true);
    expect(findingsOf(diagnostics, 'Method/OptionalBinaryRequestBody')).toMatchObject([
      {
        severity: 'note',
        location: { spec: { jsonPointer: '/paths/~1files~1optional/put/requestBody' } },
      },
    ]);
  });

  it('a multipart array schema raises Method/InvalidBinaryUpload and drops the method', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(filesSpec, filesConfig);

    expect(findMethod(model, 'upload_list')).toBeUndefined();
    expect(findingsOf(diagnostics, 'Method/InvalidBinaryUpload')).toMatchObject([
      { severity: 'error' },
    ]);
    expect(
      findingsOf(diagnostics, 'Endpoint/NotConfigured').filter(({ message }) =>
        message.includes('/files/list'),
      ),
    ).toEqual([]);
  });

  it('text/csv with an object schema raises Response/SchemaTypeNotValidForText and is text', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(filesSpec, filesConfig);
    const exported = requireMethod(model, 'export');

    expect(exported.responseKind).toBe(ResponseKind.text);
    expect(exported.responseType).toBeNull();
    expect(findingsOf(diagnostics, 'Response/SchemaTypeNotValidForText')).toMatchObject([
      { severity: 'note' },
    ]);
  });

  it('event-stream without streaming is binary', async () => {
    const { model } = await buildInlineSdkModel(filesSpec, filesConfig);

    expect(requireMethod(model, 'events').responseKind).toBe(ResponseKind.binary);
  });

  it('x-stainless-only [python] on json picks multipart for a typescript build', async () => {
    const typescript = await buildInlineSdkModel(filesSpec, filesConfig);
    const python = await buildInlineSdkModel(filesSpec, filesConfig, ['python']);

    expect(requireMethod(typescript.model, 'choose')).toMatchObject({
      requestMediaType: 'multipart/form-data',
      requestEncoding: RequestEncoding.multipart,
    });
    expect(requireMethod(python.model, 'choose')).toMatchObject({
      requestMediaType: 'application/json',
      requestEncoding: RequestEncoding.json,
    });
  });

  it('multipart_settings.array_format repeat is read, unset is brackets, and neither raises Config/NotYetHonoured', async () => {
    const unset = await buildInlineSdkModel(filesSpec, filesConfig);
    const repeat = await buildInlineSdkModel(
      filesSpec,
      `${filesConfig}multipart_settings: { array_format: repeat }\n`,
    );
    const isMultipartFinding = ({ code, message }: IDiagnostic): boolean =>
      code === 'Config/NotYetHonoured' && message.includes('multipart_settings');

    expect(unset.model.multipartSettings).toEqual({ arrayFormat: ArrayFormat.brackets });
    expect(repeat.model.multipartSettings).toEqual({ arrayFormat: ArrayFormat.repeat });
    expect(unset.diagnostics.filter(isMultipartFinding)).toEqual([]);
    expect(repeat.diagnostics.filter(isMultipartFinding)).toEqual([]);
  });
});
