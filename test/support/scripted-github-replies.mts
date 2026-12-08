import type {
  IGithubCall,
  IGithubErrorBody,
  IGithubIssueComment,
  IGithubPull,
  IGithubReply,
  IGithubValidationError,
} from './interfaces/i-scripted-github-api.js';

/** Where every error points: a fixed documentation root, never a copied page. */
const documentationUrl = 'https://docs.github.com/rest';

/** What a list returns per page when the request names no usable `per_page`. */
const defaultPageSize = 30;

/** The most a list returns per page; the description's `per_page` parameter says "max 100". */
const maxPageSize = 100;

/**
 * Reads a positive-integer query value, falling back when it is absent, `NaN`, fractional or below 1.
 *
 * @param text - the raw query value, or `null`.
 * @param fallback - what to use instead.
 * @returns the value, or the fallback.
 */
function toPositiveInteger(text: string | null, fallback: number): number {
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 ? value : fallback;
}

/**
 * Builds an error answer.
 *
 * @param status - the HTTP status.
 * @param message - the error's one-line reason.
 * @param errors - the field-level problems, for a 422.
 * @returns the reply.
 */
export function errorReply(
  status: number,
  message: string,
  errors?: readonly IGithubValidationError[],
): IGithubReply {
  const body: IGithubErrorBody =
    errors === undefined
      ? { message, documentation_url: documentationUrl }
      : { message, documentation_url: documentationUrl, errors };
  return { status, body };
}

/**
 * Builds the 422 answer for a missing required field.
 *
 * @param resource - the kind of object being written.
 * @param field - the missing field.
 * @returns the reply.
 */
export function missingFieldReply(resource: string, field: string): IGithubReply {
  return errorReply(422, 'Validation Failed', [{ resource, code: 'missing_field', field }]);
}

/**
 * Builds the 400 answer for a body that is not a JSON object.
 *
 * @returns the reply.
 */
export function malformedJsonReply(): IGithubReply {
  return errorReply(400, 'Problems parsing JSON');
}

/**
 * Parses a JSON request body into a write shape.
 *
 * @param bodyText - the raw body; an empty body is an empty object.
 * @returns the parsed body, or `undefined` when it is not a JSON object.
 */
export function parseJsonBody<TBody extends object>(bodyText: string): TBody | undefined {
  let parsed: TBody | null;
  try {
    parsed = JSON.parse(bodyText === '' ? '{}' : bodyText) as TBody | null;
  } catch {
    return undefined;
  }
  return typeof parsed === 'object' && parsed !== null ? parsed : undefined;
}

/**
 * Takes one page of a list, with the `link` header that points at the next page when there is one.
 *
 * @param items - the whole list.
 * @param call - the request, for `per_page`, `page` and the URL of the next page.
 * @returns the reply.
 */
export function pageReply(
  items: ReadonlyArray<IGithubPull | IGithubIssueComment>,
  call: IGithubCall,
): IGithubReply {
  const perPage = Math.min(
    toPositiveInteger(call.query.get('per_page'), defaultPageSize),
    maxPageSize,
  );
  const page = toPositiveInteger(call.query.get('page'), 1);
  const body = items.slice((page - 1) * perPage, page * perPage);
  if (page * perPage >= items.length) {
    return { status: 200, body };
  }
  const nextQuery = new URLSearchParams(call.query);
  nextQuery.set('page', String(page + 1));
  const next = `${call.origin}${call.request.path}?${nextQuery.toString()}`;
  return { status: 200, body, headers: { link: `<${next}>; rel="next"` } };
}
