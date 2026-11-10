import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  type ISdkModel,
  type IStreamingHandlerModel,
  StreamingAction,
  StreamingMatch,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { StreamingSlot } from '../enums/streaming-slot.enum.js';
import type { IClientBaseSlotFill } from '../interfaces/i-client-base-slot-fill.js';
import { ClientBaseTemplateService } from './client-base-template.service.js';
import { LiteralTypeService } from './literal-type.service.js';
import { RuntimeFilesService } from './runtime-files.service.js';
import { StreamingHandlerFillService } from './streaming-handler-fill.service.js';
import { compileStrictly } from '../test-support/typescript-compile.spec-support.js';

/** The runtime tree, `runtime/src/`. */
const runtimeSourceDirectory = fileURLToPath(new URL('../../runtime/src/', import.meta.url));
const streamingPath = 'src/core/streaming.ts';
const temporaryDirectory = mkdtempSync(join(tmpdir(), 'stainlex-streaming-'));
/** Two strict compiles of the runtime tree take several seconds. */
const compileTimeoutMs = 60_000;

/** A `Stream`, as the spec reads it from a filled copy of the runtime. */
interface IStreamClass {
  /** `Stream.fromSSEResponse`. */
  fromSSEResponse(response: Response, controller: AbortController): AsyncIterable<unknown>;
  /** `Stream.fromReadableStream`. */
  fromReadableStream(
    readableStream: ReadableStream<Uint8Array>,
    controller: AbortController,
  ): AsyncIterable<unknown>;
}

/** The modules of a filled runtime copy the spec imports. */
interface IFilledRuntime {
  /** `core/streaming.ts`'s `Stream`. */
  Stream: IStreamClass;
  /** `core/error.ts`'s `APIError`. */
  APIError: abstract new (...args: never[]) => Error;
}

/** A stub body that hands out one chunk per read and records what it was asked for. */
interface IStubBody {
  /** The body. */
  body: ReadableStream<Uint8Array>;
  /** How many chunks were read. */
  readCount: () => number;
}

/** An SSE body being read through the filled handlers. */
interface ISSERead extends IStubBody {
  /** What the stream yields, or why it threw. */
  items: Promise<unknown[]>;
}

/** A handler of every action, in the forms task 73 renders (the template's vocabulary). */
const everyActionFills: ReadonlyArray<IClientBaseSlotFill<StreamingSlot>> = [
  {
    slot: StreamingSlot.sseEventHandlers,
    code: [
      "          if (sse.event === 'stop') {",
      '            await readToEnd(events);',
      '            return;',
      '          }',
      "          if (sse.event === 'halt') {",
      '            controller.abort();',
      '            return;',
      '          }',
      "          if (sse.event === 'failure') {",
      '            throw makeEventError(sse.data, response.headers);',
      '          }',
      "          if (sse.event === 'failure-detail') {",
      "            throw makeEventError(sse.data, response.headers, 'detail');",
      '          }',
      "          if (sse.event === 'checked') {",
      "            yield parseEventItem<Item>(sse.data, response.headers, 'error');",
      '            continue;',
      '          }',
      "          if (sse.event === 'skip') {",
      '            continue;',
      '          }',
      '          if (sse.event === null) {',
      '            yield parseEventItem<Item>(sse.data, response.headers);',
      '            continue;',
      '          }',
    ].join('\n'),
  },
  {
    slot: StreamingSlot.jsonlLineHandlers,
    code: [
      "          if (line.startsWith('[DONE]')) {",
      '            await readToEnd(lines);',
      '            return;',
      '          }',
      '          yield parseEventItem<Item>(line, undefined);',
    ].join('\n'),
  },
];

const clientBaseTemplateService = new ClientBaseTemplateService([], new RuntimeFilesService());
const service = new StreamingHandlerFillService(
  clientBaseTemplateService,
  new LiteralTypeService(),
);

/**
 * Builds the part of an SDK model the fills read: its handlers.
 *
 * @param streamingHandlers - the handlers, in declared order.
 * @returns the model.
 */
function withHandlers(streamingHandlers: readonly IStreamingHandlerModel[]): ISdkModel {
  return { streamingHandlers } as ISdkModel;
}

/**
 * Builds one handler.
 *
 * @param match - what it matches on.
 * @param action - what it does.
 * @param key - its event types, its data prefix, or nothing for a fallthrough handler.
 * @param errorProperty - its `error_property`, if any.
 * @returns the handler, keeping only the key it matches on, as the SDK model does.
 */
function handler(
  match: StreamingMatch,
  action: StreamingAction,
  key: ReadonlyArray<string | null> | string | null = null,
  errorProperty: string | null = null,
): IStreamingHandlerModel {
  return {
    match,
    eventTypes: match === StreamingMatch.event && Array.isArray(key) ? key : [],
    dataStartsWith: match === StreamingMatch.data && typeof key === 'string' ? key : null,
    action,
    errorProperty,
  };
}

/** The default handler list the SDK model gives when no `on_event` is configured (M2-Q41). */
const model = withHandlers([handler(StreamingMatch.fallthrough, StreamingAction.yield)]);

/** F14 acceptance 1's list: `[DONE]` is done, anything else yields. */
const acceptanceOneModel = withHandlers([
  handler(StreamingMatch.data, StreamingAction.done, '[DONE]'),
  handler(StreamingMatch.fallthrough, StreamingAction.yield),
]);

/** A handler of every action, the SDK-model form of `everyActionFills`' SSE slot. */
const everyActionModel = withHandlers([
  handler(StreamingMatch.event, StreamingAction.done, ['stop']),
  handler(StreamingMatch.event, StreamingAction.break, ['halt']),
  handler(StreamingMatch.event, StreamingAction.error, ['failure']),
  handler(StreamingMatch.event, StreamingAction.error, ['failure-detail'], 'detail'),
  handler(StreamingMatch.event, StreamingAction.yield, ['checked'], 'error'),
  handler(StreamingMatch.event, StreamingAction.continue, ['skip']),
  handler(StreamingMatch.event, StreamingAction.yield, [null]),
]);

/** Reads a fill's code as trimmed lines, so a comparison ignores indentation. */
function toTrimmedLines(
  fills: ReadonlyArray<IClientBaseSlotFill<StreamingSlot>>,
  slot: StreamingSlot,
): string[] {
  return (fills.find((fill) => fill.slot === slot)?.code ?? '')
    .split('\n')
    .map((line) => line.trim());
}

/** Reads the whole runtime tree as `src/` files, the template and client stand-in included. */
function readRuntimeTree(): IOutputFile[] {
  return readdirSync(runtimeSourceDirectory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.endsWith('.spec.ts'))
    .map((entry) => {
      const path = join(entry.parentPath, entry.name);
      const relativePath = relative(runtimeSourceDirectory, path).split(sep).join('/');
      return { path: `src/${relativePath}`, content: readFileSync(path, 'utf8') };
    });
}

/** The template's text, as written. */
function readTemplate(): string {
  return readFileSync(join(runtimeSourceDirectory, 'core/streaming.ts'), 'utf8');
}

/** Builds a stub body over the chunks given, one per read, with no read ahead. */
function buildStubBody(chunks: readonly string[]): IStubBody {
  let reads = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(stream): void {
        const chunk = chunks[reads];
        if (chunk === undefined) {
          stream.close();
          return;
        }
        reads++;
        stream.enqueue(new TextEncoder().encode(chunk));
      },
    },
    { highWaterMark: 0 },
  );
  return { body, readCount: () => reads };
}

/** Collects every item an async iterable yields. */
async function collect(items: AsyncIterable<unknown>): Promise<unknown[]> {
  const collected: unknown[] = [];
  for await (const item of items) {
    collected.push(item);
  }
  return collected;
}

afterAll(() => {
  rmSync(temporaryDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

describe('the streaming template, runtime/src/core/streaming.ts', () => {
  it('every StreamingSlot has one marker in core/streaming.ts', () => {
    const template = readTemplate();
    for (const slot of Object.values(StreamingSlot)) {
      expect(template.match(new RegExp(`@stainlex-slot ${slot}\\b`, 'g')), slot).toHaveLength(1);
    }
  });

  it(
    'the streaming template type-checks with its stand-ins, and with a fill of every action',
    () => {
      const tree = readRuntimeTree();
      const filled = clientBaseTemplateService.fillTemplate(
        readTemplate(),
        Object.values(StreamingSlot),
        everyActionFills,
      );
      const files = [...tree, { path: 'src/core/streaming-every-action.ts', content: filled }];

      expect(compileStrictly(files, temporaryDirectory)).toEqual({ status: 0, output: '' });
    },
    compileTimeoutMs,
  );
});

describe('StreamingHandlerFillService', () => {
  it('the default fill is one fallthrough yield per slot, and leaves the template less its markers', () => {
    const [file] = service.fillStreamingTemplate(model, [
      { path: streamingPath, content: readTemplate() },
    ]);
    const unmarked = readTemplate().replaceAll(/^ *\/\/ @stainlex-slot.*\n/gm, '');

    expect(service.listSlotFills(model).map(({ slot }) => slot)).toEqual(
      Object.values(StreamingSlot),
    );
    expect(file?.content).toBe(unmarked);
  });

  it("the handler fill for acceptance 1's list is a done if, then a yield", () => {
    const fills = service.listSlotFills(acceptanceOneModel);

    expect(fills.find(({ slot }) => slot === StreamingSlot.sseEventHandlers)?.code).toBe(
      [
        "        if (sse.data.startsWith('[DONE]')) {",
        '          await readToEnd(events);',
        '          return;',
        '        }',
        '        yield parseEventItem<Item>(sse.data, response.headers);',
      ].join('\n'),
    );
    expect(fills.find(({ slot }) => slot === StreamingSlot.jsonlLineHandlers)?.code).toBe(
      [
        "        if (line.startsWith('[DONE]')) {",
        '          await readToEnd(lines);',
        '          return;',
        '        }',
        '        yield parseEventItem<Item>(line, undefined);',
      ].join('\n'),
    );
  });

  it('renders every action as the vocabulary the runtime specs prove, event_type null as sse.event === null', () => {
    expect(
      toTrimmedLines(service.listSlotFills(everyActionModel), StreamingSlot.sseEventHandlers),
    ).toEqual(toTrimmedLines(everyActionFills, StreamingSlot.sseEventHandlers));
  });

  it('an event_type list is an || chain, and a JSONL slot takes no event handler', () => {
    const fills = service.listSlotFills(
      withHandlers([
        handler(StreamingMatch.event, StreamingAction.continue, ['ping', "it's"]),
        handler(StreamingMatch.fallthrough, StreamingAction.yield),
      ]),
    );

    expect(toTrimmedLines(fills, StreamingSlot.sseEventHandlers)[0]).toBe(
      "if (sse.event === 'ping' || sse.event === 'it\\'s') {",
    );
    expect(toTrimmedLines(fills, StreamingSlot.jsonlLineHandlers)).toEqual([
      'yield parseEventItem<Item>(line, undefined);',
    ]);
  });

  it('nothing after the first fallthrough handler is rendered, since it cannot be reached', () => {
    const fills = service.listSlotFills(
      withHandlers([
        handler(StreamingMatch.fallthrough, StreamingAction.yield),
        handler(StreamingMatch.data, StreamingAction.done, '[DONE]'),
      ]),
    );

    expect(toTrimmedLines(fills, StreamingSlot.sseEventHandlers)).toEqual([
      'yield parseEventItem<Item>(sse.data, response.headers);',
    ]);
  });

  it(
    "the template type-checks filled with acceptance 1's list, every action, and no handler at all",
    () => {
      const tree = readRuntimeTree();
      const files = [acceptanceOneModel, everyActionModel, withHandlers([])].map(
        (handlerModel, index) => ({
          path: `src/core/streaming-rendered-${String(index)}.ts`,
          content: clientBaseTemplateService.fillTemplate(
            readTemplate(),
            Object.values(StreamingSlot),
            service.listSlotFills(handlerModel),
          ),
        }),
      );

      expect(compileStrictly([...tree, ...files], temporaryDirectory)).toEqual({
        status: 0,
        output: '',
      });
    },
    compileTimeoutMs,
  );

  it('fills only src/core/streaming.ts', () => {
    const other = { path: 'src/core/error.ts', content: '// @stainlex-slot sseEventHandlers\n' };

    expect(service.fillStreamingTemplate(model, [other])).toEqual([other]);
  });
});

describe('the handler actions, in a filled runtime', () => {
  let runtime: IFilledRuntime;

  beforeAll(async () => {
    const directory = mkdtempSync(join(temporaryDirectory, 'run-'));
    const tree = readRuntimeTree().map((file) =>
      file.path === streamingPath
        ? {
            ...file,
            content: clientBaseTemplateService.fillTemplate(
              file.content,
              Object.values(StreamingSlot),
              everyActionFills,
            ),
          }
        : file,
    );
    for (const file of tree) {
      mkdirSync(dirname(join(directory, file.path)), { recursive: true });
      writeFileSync(join(directory, file.path), file.content);
    }
    const importFile = <TModule>(path: string): Promise<TModule> =>
      vi.importActual<TModule>(pathToFileURL(join(directory, path)).href);
    const [streaming, errors] = await Promise.all([
      importFile<Pick<IFilledRuntime, 'Stream'>>(streamingPath),
      importFile<Pick<IFilledRuntime, 'APIError'>>('src/core/error.ts'),
    ]);
    runtime = { Stream: streaming.Stream, APIError: errors.APIError };
  });

  /** Reads an SSE body of the chunks given through the filled handlers. */
  function readSSE(chunks: readonly string[], controller = new AbortController()): ISSERead {
    const stub = buildStubBody(chunks);
    return {
      ...stub,
      items: collect(runtime.Stream.fromSSEResponse(new Response(stub.body), controller)),
    };
  }

  it('done drains: the stub body is read to the end', async () => {
    const controller = new AbortController();
    const chunks = ['data: 1\n\n', 'event: stop\ndata: x\n\n', 'data: 2\n\n', 'data: 3\n\n'];
    const read = readSSE(chunks, controller);

    expect(await read.items).toEqual([1]);
    expect(read.readCount()).toBe(chunks.length);
    expect(controller.signal.aborted).toBe(false);
  });

  it('break aborts: the stub sees the abort before its last chunk', async () => {
    const controller = new AbortController();
    const chunks = ['data: 1\n\n', 'event: halt\ndata: x\n\n', 'data: 2\n\n'];
    const read = readSSE(chunks, controller);

    expect(await read.items).toEqual([1]);
    expect(controller.signal.aborted).toBe(true);
    expect(read.readCount()).toBe(2);
  });

  it('error throws APIError with the data as body, and no status', async () => {
    const failure = await readSSE(['event: failure\ndata: {"message":"boom"}\n\n']).items.catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(runtime.APIError);
    expect(failure).toMatchObject({ status: undefined, error: { message: 'boom' } });
  });

  it('error with text data throws APIError whose message is the text', async () => {
    const failure = await readSSE(['event: failure\ndata: overloaded\n\n']).items.catch(
      (error: unknown) => error,
    );

    expect(failure).toMatchObject({ status: undefined, error: undefined, message: 'overloaded' });
  });

  it('error with error_property absent carries the whole data', async () => {
    const failure = await readSSE([
      'event: failure-detail\ndata: {"message":"whole"}\n\n',
    ]).items.catch((error: unknown) => error);

    expect(failure).toMatchObject({ error: { message: 'whole' } });
  });

  it('error with error_property and text data carries the text, never "undefined"', async () => {
    const failure = await readSSE(['event: failure-detail\ndata: overloaded\n\n']).items.catch(
      (error: unknown) => error,
    );

    expect(failure).toMatchObject({ error: undefined, message: 'overloaded' });
  });

  it('error with error_property present carries only that property', async () => {
    const failure = await readSSE([
      'event: failure-detail\ndata: {"detail":{"message":"inner"},"other":1}\n\n',
    ]).items.catch((error: unknown) => error);

    expect(failure).toMatchObject({ error: { message: 'inner' } });
    expect(failure).not.toMatchObject({ error: { other: 1 } });
  });

  it('error_property true throws; false yields', async () => {
    const passed = readSSE(['event: checked\ndata: {"error":false,"n":1}\n\n']).items;
    const failure = await readSSE([
      'event: checked\ndata: {"error":{"message":"bad"}}\n\n',
    ]).items.catch((error: unknown) => error);

    expect(await passed).toEqual([{ error: false, n: 1 }]);
    expect(failure).toBeInstanceOf(runtime.APIError);
    expect(failure).toMatchObject({ error: { message: 'bad' } });
  });

  it('continue and an unmatched event are skipped', async () => {
    const read = readSSE(['event: skip\ndata: 1\n\nevent: other\ndata: 2\n\ndata: 3\n\n']);

    expect(await read.items).toEqual([3]);
  });

  it('a JSONL data_starts_with done stops yielding and drains', async () => {
    const stub = buildStubBody(['{"n":1}\n', '[DONE]\n', '{"n":2}\n']);
    const controller = new AbortController();

    const items = await collect(runtime.Stream.fromReadableStream(stub.body, controller));

    expect(items).toEqual([{ n: 1 }]);
    expect(stub.readCount()).toBe(3);
    expect(controller.signal.aborted).toBe(false);
  });
});
