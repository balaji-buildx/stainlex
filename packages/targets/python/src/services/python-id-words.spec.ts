import { beforeAll, describe, expect, it } from 'vitest';

import { oneBusAwaySurface } from '../test-support/python-surface-fixtures.spec-support.js';
import { buildSurface, readPinnedFile } from '../test-support/python-surface.spec-support.js';

/**
 * Finds the pinned line that starts with a prefix.
 *
 * @param path - the pinned file, below `src/onebusaway/`.
 * @param prefix - the line's start.
 * @returns the line.
 */
function requirePinnedLine(path: string, prefix: string): string {
  const line = readPinnedFile(oneBusAwaySurface, path)
    .split('\n')
    .find((candidate) => candidate.startsWith(prefix));
  if (line === undefined) {
    throw new Error(`no line ${prefix} in ${path}`);
  }
  return line;
}

describe('an id word after another word is ID, its plural IDs, in every Python type name (481-T)', () => {
  let files: ReadonlyMap<string, string>;

  /** One written file, below `src/onebusaway/` unless the path starts at the root. */
  function requireWritten(path: string): string {
    const content = files.get(path.startsWith('tests/') ? path : `src/onebusaway/${path}`);
    if (content === undefined) {
      throw new Error(`no ${path} in the output`);
    }
    return content;
  }

  beforeAll(async () => {
    files = (await buildSurface(oneBusAwaySurface, false)).files ?? new Map();
  }, 120_000);

  it.each([
    ['resources/route_ids_for_agency.py', 'class RouteIDsForAgencyResource('],
    ['resources/route_ids_for_agency.py', 'class AsyncRouteIDsForAgencyResource('],
    ['resources/stop_ids_for_agency.py', 'class StopIDsForAgencyResourceWithRawResponse:'],
    ['types/route_ids_for_agency_list_response.py', '__all__ = '],
    ['types/route_ids_for_agency_list_response.py', 'class RouteIDsForAgencyListResponseData('],
    ['types/route_ids_for_agency_list_response.py', 'class RouteIDsForAgencyListResponse('],
    ['types/stop_ids_for_agency_list_response.py', 'class StopIDsForAgencyListResponse('],
    ['types/__init__.py', 'from .route_ids_for_agency_list_response import'],
    ['_client.py', '    from .resources.route_ids_for_agency import'],
    [
      'types/arrivals_and_departures_for_location_list_response.py',
      'class ArrivalsAndDeparturesForLocationListResponseDataEntryNearbyStopID(',
    ],
  ])('%s writes the pinned line %s… (O@b90fe1f)', (path, prefix) => {
    expect(requireWritten(path)).toContain(requirePinnedLine(path, prefix));
  });

  it('keeps each module name, the plural one snake_case word (O types/route_ids_for_agency_list_response.py@b90fe1f)', () => {
    expect(files.has('src/onebusaway/types/route_ids_for_agency_list_response.py')).toBe(true);
    expect(files.has('src/onebusaway/resources/stop_ids_for_agency.py')).toBe(true);
  });

  it('names the generated test classes the same way (O tests/api_resources/test_route_ids_for_agency.py:17,59@b90fe1f)', () => {
    const tests = requireWritten('tests/api_resources/test_route_ids_for_agency.py');

    expect(tests).toContain('class TestRouteIDsForAgency:');
    expect(tests).toContain('class TestAsyncRouteIDsForAgency:');
  });

  it('writes no type name with an Id or Ids word after another word', () => {
    const idWords = [...files.values()].flatMap((content) =>
      [...content.matchAll(/^class (\w+)/gm)]
        .map(([, name]) => name ?? '')
        .filter((name) => /.Ids?(?![a-z])/.test(name)),
    );

    expect(idWords).toEqual([]);
  });
});
