import type { IConformanceNamePair } from '@stainlex/writer-kit';

/**
 * The client options every skeleton client takes, by neutral name (D77): the keyword-only constructor
 * arguments of the observed client (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 3) that the skeleton writes.
 */
export const builtInClientOptionNames: readonly IConformanceNamePair[] = [
  { neutral: 'base_url', target: 'base_url' },
  { neutral: 'timeout', target: 'timeout' },
  { neutral: 'max_retries', target: 'max_retries' },
  { neutral: 'default_headers', target: 'default_headers' },
  { neutral: 'default_query', target: 'default_query' },
];

/**
 * The `environment` argument of a client with two or more environments, by neutral name: a `Literal`
 * of the environment names (`L _client.py:140@a345491`), as `ClientEnvironmentService` writes it.
 */
export const environmentClientOptionName: IConformanceNamePair = {
  neutral: 'environment',
  target: 'environment',
};

/**
 * The per-request options every skeleton method takes, by neutral name: the observed keyword tail
 * (`python-output-observed-v1-2.md`, topic 6).
 */
export const builtInRequestOptionNames: readonly IConformanceNamePair[] = [
  { neutral: 'headers', target: 'extra_headers' },
  { neutral: 'query', target: 'extra_query' },
  { neutral: 'body', target: 'extra_body' },
  { neutral: 'timeout', target: 'timeout' },
];

/**
 * The per-request idempotency key of a client with an idempotency header: the keyword a method that
 * is not a GET takes after the keyword tail (F22 task 415 note, an UNCONFIRMED shape, F12 contract 7).
 */
export const idempotencyKeyRequestOptionName: IConformanceNamePair = {
  neutral: 'idempotency_key',
  target: 'idempotency_key',
};

/**
 * The names the skeleton's client already has, which no client option may take: its constructor's
 * built-in arguments and the members of the client and its base (`_client.py`, `_base_client.py`).
 */
export const takenClientMemberNames: readonly string[] = [
  ...builtInClientOptionNames.map(({ target }) => target),
  'http_client',
  'auth_headers',
  'get',
  'request',
];
