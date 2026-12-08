import type { IClientFlavour } from '../interfaces/i-client-flavour.js';

/** The parameters every `request` signature opens with. */
const requestHead: readonly string[] = [
  '        self,',
  '        cast_to: Type[ResponseT],',
  '        options: FinalRequestOptions,',
  '        *,',
];

/**
 * The tail of each of the sync base client's `request` overloads, in its order: a stream, a parsed
 * body, and either (`SyncAPIClient.request` in the runtime's `_base_client.py`).
 */
const syncRequestOverloads: ReadonlyArray<readonly string[]> = [
  [
    '        stream: Literal[True],',
    '        stream_cls: type[_StreamT],',
    '    ) -> _StreamT: ...',
  ],
  ['        stream: Literal[False] = False,', '    ) -> ResponseT: ...'],
  [
    '        stream: bool = False,',
    '        stream_cls: type[_StreamT] | None = None,',
    '    ) -> ResponseT | _StreamT: ...',
  ],
];

/** The async base client's overloads, in its order (`AsyncAPIClient.request`). */
const asyncRequestOverloads: ReadonlyArray<readonly string[]> = [
  ['        stream: Literal[False] = False,', '    ) -> ResponseT: ...'],
  [
    '        stream: Literal[True],',
    '        stream_cls: type[_AsyncStreamT],',
    '    ) -> _AsyncStreamT: ...',
  ],
  [
    '        stream: bool,',
    '        stream_cls: type[_AsyncStreamT] | None = None,',
    '    ) -> ResponseT | _AsyncStreamT: ...',
  ],
];

/**
 * Writes the replay of a call the API rejected with 401 after it sent an OAuth2 token (F11 contract
 * 6, protocol task 44): the token is discarded and the call is sent again once, with a fresh one.
 *
 * @remarks
 * The replay continues the call's remaining retries and keeps the retry count of the attempt it
 * replays, as the TypeScript target does (`makeRequest(options, retriesRemaining)`). The base client
 * counts attempts from zero on every `request`, so the count and the budget are carried by a
 * `CallState` the client's `request` creates and `_prepare_options`, which runs once per attempt,
 * updates. The backoff of a replay's own retries restarts its schedule: UNCONFIRMED.
 * - `request` is overloaded in the base client, so the override repeats its overloads: an override
 *   with the implementation's signature alone is incompatible with them under mypy and pyright strict
 *   (M5 task 427).
 */
export class ClientReplayService {
  /**
   * Names the imports the replay needs besides `_prepare_options`'s.
   *
   * @returns the import lines.
   */
  renderImports(): string[] {
    return [
      'from typing import Type, Literal, overload',
      'from ._compat import model_copy',
      'from ._types import ResponseT',
      'from ._base_client import _StreamT, _AsyncStreamT',
      'from ._oauth import CallState, OAuthTokens, AsyncOAuthTokens, call_state',
    ];
  }

  /**
   * Writes what `_prepare_options` records about the attempt, before the token is attached: the
   * attempt is counted, and a replayed call sends the count of the attempt it replays.
   *
   * @returns the lines, indented as a method body.
   */
  renderAttemptState(): string[] {
    return [
      '        state = call_state.get() or CallState()',
      '        state.attempts += 1',
      '        if state.replays:',
      '            headers["x-stainless-retry-count"] = str(state.attempts - 1 - state.replays)',
    ];
  }

  /**
   * Writes `request` and the options of the replay.
   *
   * @param flavour - the class's side of the wire.
   * @returns the lines, indented as class members.
   */
  renderReplay(flavour: IClientFlavour): string[] {
    const asyncWord = flavour.isAsync ? 'async ' : '';
    const awaitWord = flavour.isAsync ? 'await ' : '';
    const streamType = flavour.isAsync ? '_AsyncStreamT' : '_StreamT';
    const call = (options: string): string =>
      `${awaitWord}super().request(cast_to, ${options}, stream=stream, stream_cls=stream_cls)`;
    const overloads = (flavour.isAsync ? asyncRequestOverloads : syncRequestOverloads).flatMap(
      (tail) => ['    @overload', `    ${asyncWord}def request(`, ...requestHead, ...tail, ''],
    );
    return [
      '    def _replay_options(self, options: FinalRequestOptions, state: CallState) -> FinalRequestOptions:',
      '        replayed = model_copy(options)',
      '        replayed.max_retries = max(options.get_max_retries(self.max_retries) - (state.attempts - 1), 0)',
      '        state.replays += 1',
      '        return replayed',
      '',
      ...overloads,
      '    @override',
      `    ${asyncWord}def request(`,
      ...requestHead,
      '        stream: bool = False,',
      `        stream_cls: type[${streamType}] | None = None,`,
      `    ) -> ResponseT | ${streamType}:`,
      "        # The key is fixed here so the second send keeps the first one's idempotency key.",
      '        options = self._first_attempt_options(options)',
      '        state = CallState()',
      '        reset = call_state.set(state)',
      '        try:',
      '            try:',
      `                return ${call('options')}`,
      '            except AuthenticationError:',
      '                if state.token is None:',
      '                    raise',
      '                self._oauth_tokens.discard(state.token)',
      `            return ${call('self._replay_options(options, state)')}`,
      '        finally:',
      '            call_state.reset(reset)',
      '',
    ];
  }
}
