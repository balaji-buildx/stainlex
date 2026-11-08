import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';
import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel } from './sdk-model-build.spec-support.js';

/**
 * A messages and files API: a dual-mode streaming create, a plain retrieve, a multipart upload of
 * a required file beside a purpose, and a cursor-id list.
 */
const messagesSpec = [
  'openapi: 3.1.0',
  'info: { title: Messages, version: 1.0.0 }',
  'components:',
  '  schemas:',
  '    Message: { type: object, properties: { id: { type: string } } }',
  'paths:',
  '  /messages:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema: { type: object, required: [model], properties: { model: { type: string }, stream: { type: boolean } } }',
  '      responses:',
  "        '200':",
  '          description: ok',
  '          content:',
  "            application/json: { schema: { $ref: '#/components/schemas/Message' } }",
  '            text/event-stream: { schema: { type: string } }',
  '    get:',
  '      parameters:',
  '        - { name: starting_after, in: query, schema: { type: string } }',
  '      responses:',
  "        '200':",
  '          description: ok',
  '          content:',
  '            application/json:',
  '              schema:',
  '                type: object',
  '                properties:',
  "                  data: { type: array, items: { $ref: '#/components/schemas/Message' } }",
  '                  has_more: { type: boolean }',
  '  /messages/{message_id}:',
  '    get:',
  '      parameters:',
  '        - { name: message_id, in: path, required: true, schema: { type: string } }',
  "      responses: { '200': { description: ok, content: { application/json: { schema: { $ref: '#/components/schemas/Message' } } } } }",
  '  /files:',
  '    post:',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          multipart/form-data:',
  '            schema:',
  '              type: object',
  '              required: [file, purpose]',
  '              properties:',
  '                file: { type: string, format: binary }',
  '                purpose: { type: string }',
  '                meta: { type: object, properties: { doc: { type: string, format: binary } } }',
  "      responses: { '200': { description: ok, content: { application/json: { schema: { $ref: '#/components/schemas/Message' } } } } }",
  '  /complete:',
  '    post:',
  '      requestBody:',
  '        content:',
  '          application/json:',
  '            schema: { type: object, properties: { prompt: { type: string }, stream: { type: boolean } } }',
  "      responses: { '200': { description: ok, content: { text/event-stream: { schema: { type: string } } } } }",
  '  /accounts/{account_id}/apps:',
  '    post:',
  '      parameters:',
  '        - { name: account_id, in: path, required: true, schema: { type: string } }',
  '      requestBody:',
  '        required: true',
  '        content:',
  '          application/json:',
  '            schema:',
  '              anyOf:',
  '                - { title: Hosted App, type: object, required: [domain], properties: { domain: { type: string } } }',
  '                - { title: Bookmark App, type: object, required: [url], properties: { url: { type: string } } }',
  "      responses: { '200': { description: ok, content: { application/json: { schema: { $ref: '#/components/schemas/Message' } } } } }",
  '',
].join('\n');

/** A cursor-id scheme that fits `GET /messages`. */
const cursorIdScheme = [
  'pagination:',
  '  - name: cursor_id_page',
  '    type: cursor_id',
  '    request:',
  '      starting_after: { type: string, x-stainless-pagination-property: { purpose: next_cursor_id_param } }',
  '    response:',
  '      data:',
  '        type: array',
  '        x-stainless-pagination-property: { purpose: items }',
  '        items:',
  '          type: object',
  '          properties:',
  '            id: { type: string, x-stainless-pagination-property: { purpose: cursor_item_id } }',
  '      has_more: { type: boolean, x-stainless-pagination-property: { purpose: has_next_page } }',
];

/** The options that shape the messages config. */
interface IMessagesConfigOptions {
  /** The `readme.example_requests` slots, one flow map per line; `null` writes no `readme`. */
  slots: readonly string[] | null;
  /** Whether `create` streams. */
  isStreaming?: boolean;
  /** Whether `create`'s streaming `skip` leaves TypeScript (`node`) out. */
  isStreamingSkipped?: boolean;
  /** Whether `complete`, a second streaming method TypeScript writes, is configured. */
  hasWrittenCompletion?: boolean;
  /** Whether the cursor-id scheme is configured, which makes `list` paginated. */
  isPaginated?: boolean;
}

/** Writes the messages config. */
function messagesConfig({
  slots,
  isStreaming = true,
  isStreamingSkipped = false,
  hasWrittenCompletion = false,
  isPaginated = false,
}: IMessagesConfigOptions): string {
  const streamingBlock = isStreamingSkipped
    ? '{ param_discriminator: stream, skip: [node] }'
    : '{ param_discriminator: stream }';
  return [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    ...(isPaginated ? cursorIdScheme : []),
    'resources:',
    '  messages:',
    '    models: { message: Message }',
    '    methods:',
    isStreaming
      ? `      create: { endpoint: post /messages, streaming: ${streamingBlock} }`
      : '      create: post /messages',
    '      retrieve: get /messages/{message_id}',
    ...(hasWrittenCompletion
      ? ['      complete: { endpoint: post /complete, streaming: { param_discriminator: stream } }']
      : []),
    '      list: get /messages',
    '  files:',
    '    methods:',
    '      upload: post /files',
    '  apps:',
    '    methods:',
    "      create: { endpoint: 'post /accounts/{account_id}/apps', positional_params: [] }",
    ...(slots === null
      ? []
      : ['readme:', '  example_requests:', ...slots.map((slot) => `    ${slot}`)]),
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

/** The default slot every config below starts from. */
const defaultSlot =
  "default: { endpoint: 'get /messages/{message_id}', params: { message_id: m1 } }";

/** The findings of one code. */
function findingsOf(diagnostics: readonly IDiagnostic[], code: string): IDiagnostic[] {
  return diagnostics.filter((diagnostic) => diagnostic.code === code);
}

describe('README slot fit: the missing pagination and streaming snippets (F34, OD-61)', () => {
  it('pagination without readme.example_requests.pagination raises Readme/MissingPaginationSnippet', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({ slots: [defaultSlot], isStreaming: false, isPaginated: true }),
    );

    expect(findingsOf(diagnostics, 'Readme/MissingPaginationSnippet')).toMatchObject([
      {
        severity: DiagnosticSeverity.warning,
        location: {
          spec: null,
          config: { keyPath: 'readme.example_requests' },
        },
      },
    ]);
    expect(findingsOf(diagnostics, 'Readme/MissingStreamingSnippet')).toEqual([]);
  });

  it('a streaming method without readme.example_requests.streaming raises Readme/MissingStreamingSnippet', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({ slots: [defaultSlot] }),
    );

    expect(findingsOf(diagnostics, 'Readme/MissingStreamingSnippet')).toEqual([
      expect.objectContaining({ severity: DiagnosticSeverity.warning }),
    ]);
    expect(findingsOf(diagnostics, 'Readme/MissingPaginationSnippet')).toEqual([]);
  });

  it('raises both when the config has no readme at all', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({ slots: null, isPaginated: true }),
    );

    expect(diagnostics.map(({ code }) => code)).toEqual(
      expect.arrayContaining(['Readme/MissingPaginationSnippet', 'Readme/MissingStreamingSnippet']),
    );
  });

  it('points a snippet warning with no readme block at the start of the config, naming the missing key', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({ slots: null, isStreaming: false, isPaginated: true }),
    );

    expect(findingsOf(diagnostics, 'Readme/MissingPaginationSnippet')).toMatchObject([
      {
        location: {
          spec: null,
          config: { line: 1, column: 1, keyPath: 'readme.example_requests.pagination' },
        },
      },
    ]);
  });

  it('counts only streaming methods a generated target writes: one TypeScript skips raises no MissingStreamingSnippet', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({ slots: [defaultSlot], isStreamingSkipped: true }),
    );

    expect(findingsOf(diagnostics, 'Readme/MissingStreamingSnippet')).toEqual([]);
  });

  it('fires only when the slot key is absent: a set slot that does not resolve raises neither', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          'pagination: { endpoint: get /nowhere }',
          'streaming: { endpoint: get /nowhere }',
        ],
        isPaginated: true,
      }),
    );

    expect(findingsOf(diagnostics, 'ReadmeExample/EndpointNotConfigured')).toHaveLength(2);
    expect(findingsOf(diagnostics, 'Readme/MissingPaginationSnippet')).toEqual([]);
    expect(findingsOf(diagnostics, 'Readme/MissingStreamingSnippet')).toEqual([]);
  });
});

describe('README slot fit: the streaming slot (F34, OD-61)', () => {
  it('a streaming slot naming the dual-mode method resolves without its discriminator, which the README writes', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [defaultSlot, 'streaming: { endpoint: post /messages, params: { model: claude } }'],
      }),
    );

    expect(model.readmeExamples.find(({ name }) => name === 'streaming')).toMatchObject({
      methodName: 'create',
      params: { model: 'claude' },
    });
    expect(
      diagnostics.filter(
        ({ code }) => code.startsWith('ReadmeExample/') || code.startsWith('Readme/'),
      ),
    ).toEqual([]);
  });

  it('a streaming slot naming a method that does not stream is ReadmeExample/MethodNotStreaming', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [defaultSlot, "streaming: { endpoint: 'get /messages/{message_id}' }"],
      }),
    );

    expect(findingsOf(diagnostics, 'ReadmeExample/MethodNotStreaming')).toMatchObject([
      {
        severity: DiagnosticSeverity.warning,
        location: {
          spec: null,
          config: { keyPath: 'readme.example_requests.streaming.endpoint' },
        },
      },
    ]);
    expect(findingsOf(diagnostics, 'Config/KeyNotApplicable')).toEqual([]);
  });

  it('a streaming slot naming a method TypeScript does not stream (skip: [node]) is ReadmeExample/MethodNotStreaming', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [defaultSlot, 'streaming: { endpoint: post /messages, params: { model: claude } }'],
        isStreamingSkipped: true,
        hasWrittenCompletion: true,
      }),
    );

    expect(diagnostics.map(({ code }) => code)).toContain('ReadmeExample/MethodNotStreaming');
    expect(diagnostics.map(({ code }) => code)).not.toContain('Config/KeyNotApplicable');
  });

  it('a streaming slot naming a method TypeScript skips, when no other method streams for TypeScript, is Config/KeyNotApplicable', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [defaultSlot, 'streaming: { endpoint: post /messages, params: { model: claude } }'],
        isStreamingSkipped: true,
      }),
    );

    expect(findingsOf(diagnostics, 'Config/KeyNotApplicable')).toMatchObject([
      { location: { spec: null, config: { keyPath: 'readme.example_requests.streaming' } } },
    ]);
    expect(findingsOf(diagnostics, 'ReadmeExample/MethodNotStreaming')).toEqual([]);
  });

  it('a streaming slot on an SDK with no streaming method is Config/KeyNotApplicable at the slot', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [defaultSlot, "streaming: { endpoint: 'get /messages/{message_id}' }"],
        isStreaming: false,
      }),
    );

    expect(findingsOf(diagnostics, 'Config/KeyNotApplicable')).toMatchObject([
      {
        severity: DiagnosticSeverity.error,
        location: {
          spec: null,
          config: { keyPath: 'readme.example_requests.streaming' },
        },
      },
    ]);
    expect(findingsOf(diagnostics, 'ReadmeExample/MethodNotStreaming')).toEqual([]);
  });
});

describe('README slot fit: the file_uploads slot (F34)', () => {
  it('a file_uploads slot with no file_param is one ReadmeExample/MissingParam at the slot, file_path included (OD-70)', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          'file_uploads: { endpoint: post /files, params: { purpose: x }, file_path: docs/a.pdf }',
        ],
      }),
    );

    expect(findingsOf(diagnostics, 'ReadmeExample/MissingParam')).toMatchObject([
      {
        severity: DiagnosticSeverity.note,
        location: { spec: null, config: { keyPath: 'readme.example_requests.file_uploads' } },
      },
    ]);
    expect(findingsOf(diagnostics, 'ReadmeExample/MissingParam')[0]?.message).toContain(
      'docs/a.pdf',
    );
    expect(model.readmeExamples.find(({ name }) => name === 'file_uploads')?.fileParam).toBeNull();
  });

  it('a file_param naming an object that holds a file says only a top-level file parameter is supported', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          'file_uploads: { endpoint: post /files, params: { purpose: x }, file_param: meta }',
        ],
      }),
    );

    expect(findingsOf(diagnostics, 'ReadmeExample/InvalidParameter')[0]?.message).toContain(
      'top-level',
    );
  });

  it('a file_param naming a field of a spread body is a parameter, so InvalidParameter, never UnknownProperty', async () => {
    const { diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          "file_uploads: { endpoint: 'post /accounts/{account_id}/apps', params: { account_id: a1, domain: d }, file_param: domain }",
        ],
      }),
    );

    expect(
      findingsOf(diagnostics, 'ReadmeExample/UnknownProperty').map(({ message }) => message),
    ).toEqual([]);
    expect(findingsOf(diagnostics, 'ReadmeExample/InvalidParameter')).toHaveLength(1);
  });

  it('file_param names the file the README supplies, so the file is not a missing param', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          'file_uploads: { endpoint: post /files, params: { purpose: fine-tune }, file_param: file }',
        ],
      }),
    );

    expect(model.readmeExamples.find(({ name }) => name === 'file_uploads')).toMatchObject({
      methodName: 'upload',
      params: { purpose: 'fine-tune' },
      fileParam: 'file',
      filePath: null,
    });
    expect(findingsOf(diagnostics, 'ReadmeExample/MissingParam')).toEqual([]);
  });

  it('a file_param that is not a parameter of the method is ReadmeExample/UnknownProperty, and no file is written', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          'file_uploads: { endpoint: post /files, params: { purpose: x, file: y }, file_param: upload }',
        ],
      }),
    );

    expect(findingsOf(diagnostics, 'ReadmeExample/UnknownProperty')).toMatchObject([
      {
        severity: DiagnosticSeverity.note,
        location: {
          spec: null,
          config: { keyPath: 'readme.example_requests.file_uploads.file_param' },
        },
      },
    ]);
    expect(model.readmeExamples.find(({ name }) => name === 'file_uploads')?.fileParam).toBeNull();
  });

  it('a file_param naming a parameter that is not a file is ReadmeExample/InvalidParameter, and no file is written', async () => {
    const { model, diagnostics } = await buildInlineSdkModel(
      messagesSpec,
      messagesConfig({
        slots: [
          defaultSlot,
          'file_uploads: { endpoint: post /files, params: { file: y, purpose: x }, file_param: purpose }',
        ],
      }),
    );

    expect(findingsOf(diagnostics, 'ReadmeExample/InvalidParameter')).toEqual([
      expect.objectContaining({ severity: DiagnosticSeverity.note }),
    ]);
    expect(model.readmeExamples.find(({ name }) => name === 'file_uploads')?.fileParam).toBeNull();
  });
});
