import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { SpecPointerService } from '@stainlex/openapi';
import { ModelNamingService } from '@stainlex/sdk-model';
import { createTypescriptModule } from '@stainlex/target-typescript';
import { afterAll, describe, expect, it } from 'vitest';

import { createArtefactsModule } from '../artefacts.module.js';
import { buildModel } from './sdk-pipeline.spec-support.js';

const { typeScriptWriter, typeScriptNamingService } = createTypescriptModule(
  new ModelNamingService(),
);
const { readmeFileService } = createArtefactsModule(
  typeScriptWriter.languageProfile,
  typeScriptNamingService,
  new SpecPointerService(),
);
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-readme-streaming-'));

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true });
});

/** A dual-mode streaming create, a plain retrieve and a multipart upload of a file beside a purpose. */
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
  '              properties: { file: { type: string, format: binary }, purpose: { type: string } }',
  "      responses: { '200': { description: ok, content: { application/json: { schema: { $ref: '#/components/schemas/Message' } } } } }",
  '',
].join('\n');

/**
 * Writes the messages config.
 *
 * @param slots - the `readme.example_requests` slots besides `default`, one flow map per line.
 * @param streamingBlock - `create`'s `streaming` block, or `null` when it does not stream.
 */
function messagesConfig(
  slots: readonly string[],
  streamingBlock: string | null = '{ param_discriminator: stream }',
): string {
  return [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    'resources:',
    '  messages:',
    '    models: { message: Message }',
    '    methods:',
    streamingBlock === null
      ? '      create: post /messages'
      : `      create: { endpoint: post /messages, streaming: ${streamingBlock} }`,
    '      retrieve: get /messages/{message_id}',
    '  files:',
    '    methods:',
    '      upload: post /files',
    'readme:',
    '  example_requests:',
    "    default: { endpoint: 'get /messages/{message_id}', params: { message_id: m1 } }",
    ...slots.map((slot) => `    ${slot}`),
    'targets:',
    '  typescript: { package_name: acme }',
    '',
  ].join('\n');
}

/** Builds the README of the messages SDK under a config. */
async function renderReadme(config: string): Promise<string> {
  return readmeFileService.build(await buildModel(temporaryDirectory, messagesSpec, config))
    .content;
}

/** The text of one `##` section, from its heading to the next `##` heading. */
function sectionOf(content: string, heading: string): string {
  const [, rest = ''] = content.split(`${heading}\n`);
  return rest.split(/\n## /)[0] ?? '';
}

const streamingSlot = 'streaming: { endpoint: post /messages, params: { model: claude } }';
const uploadSlot =
  'file_uploads: { endpoint: post /files, params: { purpose: fine-tune }, file_param: file }';

describe('ReadmeStreamingUploadSectionService: streaming (F34, OD-61 point 7)', () => {
  it('iterates the streaming slot with for await, passing stream: true to a dual-mode method', async () => {
    const readme = await renderReadme(messagesConfig([streamingSlot]));

    expect(sectionOf(readme, '## Streaming responses')).toContain(
      [
        '```ts',
        "const stream = await client.messages.create({ model: 'claude', stream: true });",
        'for await (const event of stream) {',
        '  console.log(event);',
        '}',
        '```',
      ].join('\n'),
    );
  });

  it("names the stream variable from the slot's assign_to (UNCONFIRMED: the stream, not each event)", async () => {
    const readme = await renderReadme(
      messagesConfig([
        'streaming: { endpoint: post /messages, params: { model: claude }, assign_to: events }',
      ]),
    );

    expect(sectionOf(readme, '## Streaming responses')).toContain(
      [
        "const events = await client.messages.create({ model: 'claude', stream: true });",
        'for await (const event of events) {',
      ].join('\n'),
    );
  });

  it("inherits default's assign_to as the stream variable when the slot sets none (UNCONFIRMED)", async () => {
    const readme = await renderReadme(
      messagesConfig([
        "default: { endpoint: 'get /messages/{message_id}', params: { message_id: m1 }, assign_to: reply }",
        streamingSlot,
      ]),
    );

    expect(sectionOf(readme, '## Streaming responses')).toContain(
      "const reply = await client.messages.create({ model: 'claude', stream: true });",
    );
  });

  it('writes the streaming section after usage and before the errors', async () => {
    const readme = await renderReadme(messagesConfig([streamingSlot]));

    expect(readme.indexOf('## Usage')).toBeLessThan(readme.indexOf('## Streaming responses'));
    expect(readme.indexOf('## Streaming responses')).toBeLessThan(
      readme.indexOf('## Handling errors'),
    );
  });

  it('a streaming SDK without a streaming slot gets prose and no call', async () => {
    const section = sectionOf(await renderReadme(messagesConfig([])), '## Streaming responses');

    expect(section).not.toBe('');
    expect(section).not.toContain('```');
  });

  it('a slot naming a method that does not stream shows no call', async () => {
    const section = sectionOf(
      await renderReadme(
        messagesConfig([
          "streaming: { endpoint: 'get /messages/{message_id}', params: { message_id: m1 } }",
        ]),
      ),
      '## Streaming responses',
    );

    expect(section).not.toContain('```');
  });

  it('an SDK whose only streaming method TypeScript skips (skip: [node]) has no streaming section (OD-70)', async () => {
    expect(
      await renderReadme(messagesConfig([], '{ param_discriminator: stream, skip: [node] }')),
    ).not.toContain('## Streaming responses');
  });

  it('an SDK with no streaming method has no streaming section', async () => {
    expect(await renderReadme(messagesConfig([], null))).not.toContain('## Streaming responses');
  });
});

describe('ReadmeStreamingUploadSectionService: file uploads (F34)', () => {
  it('writes the file into file_param, from disk at file_path (default my/file.txt) and through toFile', async () => {
    const section = sectionOf(await renderReadme(messagesConfig([uploadSlot])), '## File uploads');

    expect(section).toContain("import fs from 'fs';\nimport Acme, { toFile } from 'acme';");
    expect(section).toContain(
      "await client.files.upload({ file: fs.createReadStream('my/file.txt'), purpose: 'fine-tune' });",
    );
    expect(section).toContain(
      "await client.files.upload({ file: await toFile(Buffer.from('my bytes'), 'file.txt'), purpose: 'fine-tune' });",
    );
  });

  it('reads the file from file_path when the slot sets it', async () => {
    const section = sectionOf(
      await renderReadme(
        messagesConfig([
          'file_uploads: { endpoint: post /files, params: { purpose: x }, file_param: file, file_path: docs/report.pdf }',
        ]),
      ),
      '## File uploads',
    );

    expect(section).toContain("file: fs.createReadStream('docs/report.pdf')");
  });

  it('writes no file uploads section without a file_uploads slot', async () => {
    expect(await renderReadme(messagesConfig([]))).not.toContain('## File uploads');
  });

  it('writes no file uploads section for a file_param that is not a file', async () => {
    expect(
      await renderReadme(
        messagesConfig([
          'file_uploads: { endpoint: post /files, params: { purpose: x, file: y }, file_param: purpose }',
        ]),
      ),
    ).not.toContain('## File uploads');
  });

  it('writes no file uploads section for a slot with no file_param (OD-70)', async () => {
    expect(
      await renderReadme(
        messagesConfig(['file_uploads: { endpoint: post /files, params: { purpose: x } }']),
      ),
    ).not.toContain('## File uploads');
  });
});
