import {
  type IStreamingHandlerModel,
  ModelNamingService,
  StreamingAction,
  StreamingMatch,
} from '@stainlex/sdk-model';
import type { IOutputFile } from '@stainlex/writer-kit';
import { beforeAll, describe, expect, it } from 'vitest';

import { buildConformanceFixtureModel, buildFixtureModel } from '../../test/fixture-model.js';
import { hasJsonLinesMethod } from '../constants/runtime-templates.constant.js';
import { RuntimeTemplateSlotFault } from '../enums/runtime-template-slot-fault.enum.js';
import { RuntimeTemplateSlotException } from '../exceptions/runtime-template-slot.exception.js';
import { PythonLayoutService } from './python-layout.service.js';
import { PythonNamingService } from './python-naming.service.js';
import { skeletonFixtureDirectory, withPythonPackage } from './python-fixture.spec-support.js';
import { RuntimeFilesService } from './runtime-files.service.js';
import { RuntimeTemplateService } from './runtime-template.service.js';
import { StreamingHandlerRenderService } from './streaming-handler-render.service.js';

/** The SDK model's default handler: one fallthrough `yield`. */
const fallthroughYield: IStreamingHandlerModel = {
  match: StreamingMatch.fallthrough,
  eventTypes: [],
  dataStartsWith: null,
  action: StreamingAction.yield,
  errorProperty: null,
};

/** The SDK model's default `on_event` list. */
const defaultHandlers: readonly IStreamingHandlerModel[] = [fallthroughYield];

/**
 * The stock sync loop, as I and O write it (`O _streaming.py:60-65@b90fe1f`, `I :57-62@12b6674`),
 * less O's comment.
 */
const stockLoop = [
  '        try:',
  '            for sse in iterator:',
  '                yield process_data(data=sse.json(), cast_to=cast_to, response=response)',
  '        finally:',
].join('\n');

/** Finds one file's content by its name. */
function requireContent(files: readonly IOutputFile[], name: string): string {
  const file = files.find(({ path }) => path.endsWith(`/${name}`));
  if (file === undefined) {
    throw new Error(`no ${name}`);
  }
  return file.content;
}

describe('RuntimeTemplateService', () => {
  const service = new RuntimeTemplateService(new StreamingHandlerRenderService());
  let slotted: IOutputFile[];

  beforeAll(async () => {
    ({ slotted } = await new RuntimeFilesService().readTemplateFiles('acme', 'Acme'));
  });

  it("writes the stock loop for the default handler list, and I and O's _response.py without JSON Lines", () => {
    const files = service.fillTemplates(slotted, defaultHandlers, false, false);
    const streaming = requireContent(files, '_streaming.py');
    const response = requireContent(files, '_response.py');

    expect(streaming).toContain(stockLoop);
    expect(streaming).toContain(
      '            async for sse in iterator:\n                yield process_data(data=sse.json(), cast_to=cast_to, response=response)\n        finally:',
    );
    expect(response).not.toMatch(/jsonl|JSONLDecoder/);
    expect(files.map(({ content }) => content).join('\n')).not.toContain('@stainlex-slot');
  });

  it("lumaai-python-6360134a: types an error's body `object | None`, as every pinned SDK does (parity round 1, M7; O _exceptions.py:29,40,63@b90fe1f)", async () => {
    const { bannered } = await new RuntimeFilesService().readTemplateFiles('acme', 'Acme');
    const exceptions = requireContent(bannered, '_exceptions.py');

    expect(exceptions).toContain('    body: object | None\n');
    expect(exceptions).toContain(
      'def __init__(self, message: str, request: httpx.Request, *, body: object | None) -> None:',
    );
    expect(exceptions).toContain(
      'def __init__(self, message: str, *, response: httpx.Response, body: object | None) -> None:',
    );
  });

  it('lumaai-python-6360134a: RequestOptions#security: writes no per-request security option without per-endpoint security, as L, O, I, A, H and lithic; keeps it with, as P (M7 parity round 3)', () => {
    const securityLine = /^\s*security: /m;
    const toContents = (isRequestSecurityWritten: boolean): string[] => {
      const files = service.fillTemplates(
        slotted,
        defaultHandlers,
        false,
        isRequestSecurityWritten,
      );
      return ['_types.py', '_models.py', '_base_client.py'].map((name) =>
        requireContent(files, name),
      );
    };

    expect(toContents(false).filter((content) => securityLine.test(content))).toEqual([]);
    expect(toContents(false).join('\n')).not.toContain('options["security"]');
    const [types, models, baseClient] = toContents(true);
    expect(types).toContain('    security: List[Dict[str, List[str]]]\n');
    expect(models).toContain('    security: Union[List[Dict[str, List[str]]], None] = None\n');
    expect(baseClient).toContain('    security: List[Dict[str, List[str]]] | None = None,\n');
    expect(baseClient).toContain('        options["security"] = security\n');
  });

  it('keeps the JSON Lines import and branch when a JSON Lines method is written', () => {
    const response = requireContent(
      service.fillTemplates(slotted, defaultHandlers, true, false),
      '_response.py',
    );

    expect(response).toContain('from ._decoders.jsonl import JSONLDecoder, AsyncJSONLDecoder\n');
    expect(response).toContain('issubclass(cast(Any, origin), (JSONLDecoder, AsyncJSONLDecoder))');
  });

  it("writes the streaming-handlers fixture's six rules in order, first match first", async () => {
    const { streamingHandlers } = await buildConformanceFixtureModel('streaming-handlers');
    const streaming = requireContent(
      service.fillTemplates(slotted, streamingHandlers, false, false),
      '_streaming.py',
    );

    expect(streaming).toContain(
      [
        '            for sse in iterator:',
        '                if sse.data.startswith("[DONE]"):',
        '                    for _ in iterator:',
        '                        pass',
        '                    return',
        '                if sse.event == "error":',
        '                    raise _event_error(sse, None, response)',
        '                if sse.event == "stop":',
        '                    return',
        '                if sse.event == "ping":',
        '                    continue',
        '                if sse.event == "message":',
        '                    yield process_data(data=_raise_on_error_property(sse.json(), "error", response), cast_to=cast_to, response=response)',
        '                    continue',
        '                if sse.event is None:',
        '                    yield process_data(data=_raise_on_error_property(sse.json(), "error", response), cast_to=cast_to, response=response)',
        '                    continue',
        '        finally:',
      ].join('\n'),
    );
    expect(streaming).toContain('                    async for _ in iterator:\n');
  });

  it('writes nothing after a fallthrough handler, and a configured text as a literal', () => {
    const handlers: IStreamingHandlerModel[] = [
      {
        ...fallthroughYield,
        match: StreamingMatch.data,
        dataStartsWith: '"]\n# @stainlex-slot x',
        action: StreamingAction.break,
      },
      { ...fallthroughYield, action: StreamingAction.continue },
      { ...fallthroughYield },
    ];
    const streaming = requireContent(
      service.fillTemplates(slotted, handlers, false, false),
      '_streaming.py',
    );

    expect(streaming).toContain(
      '                if sse.data.startswith("\\"]\\n# @stainlex-slot x"):\n                    return\n                continue\n        finally:',
    );
  });

  it('passes an error handler its error property', () => {
    const handlers: IStreamingHandlerModel[] = [
      { ...fallthroughYield, action: StreamingAction.error, errorProperty: 'detail' },
    ];
    const streaming = requireContent(
      service.fillTemplates(slotted, handlers, false, false),
      '_streaming.py',
    );

    expect(streaming).toContain(
      '            for sse in iterator:\n                raise _event_error(sse, "detail", response)\n',
    );
  });

  it('writes `pass` when no handler applies', () => {
    const streaming = requireContent(
      service.fillTemplates(slotted, [], false, false),
      '_streaming.py',
    );

    expect(streaming).toContain('            for sse in iterator:\n                pass\n');
  });

  it('refuses an unknown, a missing and a leftover marker', () => {
    const fill = (content: string): unknown =>
      service.fillTemplates(
        [{ path: 'src/acme/_response.py', content }],
        defaultHandlers,
        false,
        false,
      );
    const marked = (slot: string): string =>
      `# @stainlex-slot ${slot}\nx = 1\n# @stainlex-slot-end\n`;

    expect(() =>
      fill(`${marked('jsonlDecoderImport')}${marked('jsonlDecoderParse')}${marked('other')}`),
    ).toThrow(new RuntimeTemplateSlotException('other', RuntimeTemplateSlotFault.unknown));
    expect(() => fill(marked('jsonlDecoderImport'))).toThrow(
      new RuntimeTemplateSlotException('jsonlDecoderParse', RuntimeTemplateSlotFault.missing),
    );
    expect(() =>
      fill(`${marked('jsonlDecoderImport')}${marked('jsonlDecoderParse')}# @stainlex-slot-end\n`),
    ).toThrow(RuntimeTemplateSlotException);
  });
});

describe('RuntimeTemplateService, the JSON Lines decoder (F14 contract 6, ON-62)', () => {
  const service = new RuntimeTemplateService(new StreamingHandlerRenderService());
  let decoder: IOutputFile[];

  beforeAll(async () => {
    decoder = await new RuntimeFilesService().readJsonLinesFiles('acme');
  });

  it('writes the stock line loop for the default handler list', () => {
    const content = requireContent(
      service.fillTemplates(decoder, defaultHandlers, true, false),
      'jsonl.py',
    );

    expect(content).toContain(
      '        try:\n            for sse in iterator:\n                yield construct_type_unchecked(value=sse.json(), type_=self._line_type)\n        finally:\n            # However the loop ends, the connection is given back.\n            self.http_response.close()',
    );
    expect(content).toContain(
      '            async for sse in iterator:\n                yield construct_type_unchecked(value=sse.json(), type_=self._line_type)\n        finally:\n            await self.http_response.aclose()',
    );
    expect(content).not.toContain('@stainlex-slot');
  });

  it('applies only the data and fallthrough handlers to a line, which has no event name', async () => {
    const { streamingHandlers } = await buildConformanceFixtureModel('streaming-handlers');
    const content = requireContent(
      service.fillTemplates(decoder, streamingHandlers, true, false),
      'jsonl.py',
    );

    expect(content).toContain(
      [
        '            for sse in iterator:',
        '                if sse.data.startswith("[DONE]"):',
        '                    for _ in iterator:',
        '                        pass',
        '                    return',
        '        finally:',
      ].join('\n'),
    );
    expect(content).not.toContain('sse.event');
  });

  it('raises the error handler through the stream module, with the line response', () => {
    const handlers: IStreamingHandlerModel[] = [
      {
        ...fallthroughYield,
        match: StreamingMatch.data,
        dataStartsWith: '{"error"',
        action: StreamingAction.error,
        errorProperty: 'error',
      },
      { ...fallthroughYield, errorProperty: 'error' },
    ];
    const content = requireContent(
      service.fillTemplates(decoder, handlers, true, false),
      'jsonl.py',
    );

    expect(content).toContain(
      '                if sse.data.startswith("{\\"error\\""):\n                    raise _streaming._event_error(sse, "error", self.http_response)\n',
    );
    expect(content).toContain(
      '                yield construct_type_unchecked(value=_streaming._raise_on_error_property(sse.json(), "error", self.http_response), type_=self._line_type)\n',
    );
  });
});

describe('hasJsonLinesMethod', () => {
  const layout = new PythonLayoutService(new PythonNamingService(new ModelNamingService()));

  it('is true for a JSON Lines method and false for an SSE stream or none', async () => {
    const [jsonLines, sse, skeleton] = await Promise.all([
      buildConformanceFixtureModel('streaming-default'),
      buildConformanceFixtureModel('streaming-handlers'),
      buildFixtureModel(skeletonFixtureDirectory, ['python']),
    ]);

    expect(
      hasJsonLinesMethod(layout.listWrittenResources(withPythonPackage(jsonLines, 'acme'))),
    ).toBe(true);
    expect(hasJsonLinesMethod(layout.listWrittenResources(withPythonPackage(sse, 'acme')))).toBe(
      false,
    );
    expect(hasJsonLinesMethod(layout.listWrittenResources(skeleton))).toBe(false);
  });
});
