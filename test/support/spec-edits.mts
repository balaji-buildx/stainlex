import { replaceOnce } from './replace-once.mjs';

/**
 * The head's `stainless.yml` edit that renames the `account` model to `customer`, for the acme fixture
 * `test/fixtures/acme/m0`.
 *
 * @param text - the config's text.
 * @returns the edited text.
 * @throws Error when the edit does not apply exactly once.
 */
export function renameModel(text: string): string {
  return replaceOnce(text, 'models: { account: Account }', 'models: { customer: Account }');
}

/**
 * The head's `openapi.yml` edit that adds an optional `note` property to the create request body of
 * the acme fixture, which is a new optional parameter of `create`.
 *
 * @param text - the spec's text.
 * @returns the edited text.
 * @throws Error when the edit does not apply exactly once.
 */
export function addOptionalParameter(text: string): string {
  return replaceOnce(
    text,
    '                nickname:\n                  type: string\n      responses:',
    '                nickname:\n                  type: string\n                note:\n                  type: string\n      responses:',
  );
}

/**
 * The head's `stainless.yml` edit that unbinds the `accounts.retrieve` method from its config
 * endpoint, so the `x-stainless-method` extension of `renameMethodByExtension` is the only binding
 * left for `get /accounts/{account_id}`.
 *
 * @param text - the config's text.
 * @returns the edited text.
 * @throws Error when the edit does not apply exactly once.
 */
export function unbindRetrieveMethod(text: string): string {
  return replaceOnce(text, '      retrieve: get /accounts/{account_id}\n', '');
}

/**
 * The head's `openapi.yml` edit that binds the `getAccount` operation to `accounts.fetch` through
 * `x-stainless-method`, which renames the baseline's `accounts.retrieve` method (pair it with
 * `unbindRetrieveMethod`).
 *
 * @param text - the spec's text.
 * @returns the edited text.
 * @throws Error when the edit does not apply exactly once.
 */
export function renameMethodByExtension(text: string): string {
  return replaceOnce(
    text,
    '      operationId: getAccount\n',
    '      operationId: getAccount\n      x-stainless-method: accounts.fetch\n',
  );
}
