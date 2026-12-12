import type { IGcsListingPage } from '../interfaces/i-gcs-listing-page.js';

/** Parses a response body; the engine's `SyntaxError` quotes the text, so a fixed message replaces it. */
function parseJson(body: Uint8Array): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    throw new Error('Cloud Storage answered a body that is not JSON');
  }
}

/**
 * Reads the generation from an object's metadata (objects.get).
 *
 * @param body - the response body.
 * @returns the generation, a decimal string.
 * @throws when the body is not JSON or has no string `generation`; a fixed message that never carries the body.
 */
export function readGeneration(body: Uint8Array): string {
  const metadata = parseJson(body);
  if (
    typeof metadata === 'object' &&
    metadata !== null &&
    'generation' in metadata &&
    typeof metadata.generation === 'string'
  ) {
    return metadata.generation;
  }
  throw new Error('Cloud Storage answered object metadata without a generation');
}

/**
 * Reads one page of an object listing (objects.list).
 *
 * @param body - the response body.
 * @returns the page's object names and the next page's token.
 * @throws when the body is not JSON; a fixed message that never carries the body.
 */
export function readListingPage(body: Uint8Array): IGcsListingPage {
  const page = parseJson(body);
  if (typeof page !== 'object' || page === null) {
    return { names: [], nextPageToken: null };
  }
  const items: unknown[] = 'items' in page && Array.isArray(page.items) ? page.items : [];
  return {
    names: items.flatMap((item) =>
      typeof item === 'object' && item !== null && 'name' in item && typeof item.name === 'string'
        ? [item.name]
        : [],
    ),
    nextPageToken:
      'nextPageToken' in page && typeof page.nextPageToken === 'string' ? page.nextPageToken : null,
  };
}
