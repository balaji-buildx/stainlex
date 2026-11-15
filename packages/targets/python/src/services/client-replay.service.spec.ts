import { describe, expect, it } from 'vitest';

import { asyncClientFlavour, syncClientFlavour } from '../constants/client-flavours.constant.js';
import { ClientReplayService } from './client-replay.service.js';

/**
 * The OAuth2 replay overrides the base client's overloaded `request`, so it repeats the base's
 * overloads: an override with only the implementation's signature is incompatible with them under
 * mypy 1.17 and pyright strict (M5 task 427, F22 acceptance 5).
 */
describe('ClientReplayService', () => {
  const clientReplayService = new ClientReplayService();

  it("repeats the sync base client's three request overloads before the implementation", () => {
    const text = clientReplayService.renderReplay(syncClientFlavour).join('\n');

    expect(text).toContain(
      [
        '    @overload',
        '    def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: Literal[True],',
        '        stream_cls: type[_StreamT],',
        '    ) -> _StreamT: ...',
        '',
        '    @overload',
        '    def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: Literal[False] = False,',
        '    ) -> ResponseT: ...',
        '',
        '    @overload',
        '    def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: bool = False,',
        '        stream_cls: type[_StreamT] | None = None,',
        '    ) -> ResponseT | _StreamT: ...',
        '',
        '    @override',
        '    def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: bool = False,',
        '        stream_cls: type[_StreamT] | None = None,',
        '    ) -> ResponseT | _StreamT:',
      ].join('\n'),
    );
  });

  it("repeats the async base client's overloads, in its order and with its stream type", () => {
    const text = clientReplayService.renderReplay(asyncClientFlavour).join('\n');

    expect(text).toContain(
      [
        '    @overload',
        '    async def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: Literal[False] = False,',
        '    ) -> ResponseT: ...',
        '',
        '    @overload',
        '    async def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: Literal[True],',
        '        stream_cls: type[_AsyncStreamT],',
        '    ) -> _AsyncStreamT: ...',
        '',
        '    @overload',
        '    async def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: bool,',
        '        stream_cls: type[_AsyncStreamT] | None = None,',
        '    ) -> ResponseT | _AsyncStreamT: ...',
        '',
        '    @override',
        '    async def request(',
        '        self,',
        '        cast_to: Type[ResponseT],',
        '        options: FinalRequestOptions,',
        '        *,',
        '        stream: bool = False,',
        '        stream_cls: type[_AsyncStreamT] | None = None,',
        '    ) -> ResponseT | _AsyncStreamT:',
      ].join('\n'),
    );
  });

  it('imports both stream types and Literal for the overloads', () => {
    expect(clientReplayService.renderImports()).toEqual(
      expect.arrayContaining([
        'from typing import Type, Literal, overload',
        'from ._base_client import _StreamT, _AsyncStreamT',
      ]),
    );
  });
});
