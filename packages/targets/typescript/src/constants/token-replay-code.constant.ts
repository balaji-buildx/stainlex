/**
 * The fixed code an OAuth2 client-credentials scheme adds to the client base (F11 contract 6,
 * protocol task 45), which `OAuthClientCredentialsService` writes.
 *
 * @remarks
 * The runtime's `client-base.ts` holds the same code in its stand-in, where `oauth.spec.ts` tests it
 * behaviourally. The two cannot share one source, because the stand-in must stay valid TypeScript in
 * the shipped SDK shape. `token-replay-code.constant.spec.ts` compares them, whitespace-normalised,
 * so a fix to the stand-in cannot miss the generated SDK (task 45 review I1), as
 * `select-helpers-body.constant.spec.ts` does for `#selectHelpers`.
 */

/** `#tokenInvalidators`, which maps each call to how to discard the token it sent. */
export const tokenInvalidatorsField =
  '#tokenInvalidators = new WeakMap<FinalRequestOptions, () => void>();';

/** `#replayedCalls`, the calls already replayed after a 401. */
export const replayedCallsField = '#replayedCalls = new WeakSet<FinalRequestOptions>();';

/**
 * `replayWithFreshToken`'s code, after its doc comment. Whether a failure of the replay is retried
 * under the call's remaining retries is UNCONFIRMED (ruling OD-37 keeps them).
 */
export const replayWithFreshTokenCode = [
  'private async replayWithFreshToken(',
  'options: FinalRequestOptions,',
  'retriesRemaining: number,',
  'response: Response,',
  '): Promise<APIResponseProps | undefined> {',
  'const invalidateToken = this.#tokenInvalidators.get(options);',
  'if (invalidateToken === undefined || this.#replayedCalls.has(options)) {',
  'return undefined;',
  '}',
  'this.#replayedCalls.add(options);',
  'invalidateToken();',
  '// Nothing is read from a response that is replayed.',
  'await response.body?.cancel().catch(() => undefined);',
  'return this.makeRequest(options, retriesRemaining);',
  '}',
].join('\n');

/** The `authReplay` fill: `makeRequest`'s branch that replays a call after a 401. */
export const tokenReplayBranch = [
  'if (response.status === 401) {',
  'const replayed = await this.replayWithFreshToken(options, retriesLeft, response);',
  'if (replayed !== undefined) {',
  'return replayed;',
  '}',
  '}',
].join('\n');
