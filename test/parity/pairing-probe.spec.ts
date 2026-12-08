import { describe, expect, it } from 'vitest';

import { FixtureTier } from './enums/fixture-tier.enum.js';
import { fixtureMatrix } from './fixture-matrix.js';
import { probeApiMdPairing, probePairing, readPairingSurface } from './pairing-probe.js';

/** A Python `api.md` with a type block, a heading and two method lines, as the Python writer lays it. */
const pythonApiMd = [
  '# Shared Types',
  '',
  '```python',
  'from onebusaway.types import References',
  '```',
  '',
  '# Stops',
  '',
  'Methods:',
  '',
  '- <code title="get /stops/{id}">client.stops.<a href="./src/onebusaway/resources/stops.py">retrieve</a>(id) -> <a href="./src/onebusaway/types/stop.py">Stop</a></code>',
  '- <code title="get /stops">client.stops.<a href="./src/onebusaway/resources/stops.py">list</a>() -> <a href="./src/onebusaway/types/stop_list.py">StopList</a></code>',
  '',
].join('\n');

/** A Go `api.md` with one method line, whose result links are Go package links. */
const goApiMd = [
  '# Agency',
  '',
  'Methods:',
  '',
  '- <code title="get /agency/{id}">client.Agency.<a href="https://pkg.go.dev/example#AgencyService.Get">Get</a>(ctx <a href="https://pkg.go.dev/context">context</a>.<a href="https://pkg.go.dev/context#Context">Context</a>, id <a href="https://pkg.go.dev/builtin#string">string</a>) (*<a href="https://pkg.go.dev/example#Agency">Agency</a>, <a href="https://pkg.go.dev/builtin#error">error</a>)</code>',
  '',
].join('\n');

describe('reading the pairing surface from an api.md', () => {
  it('counts one endpoint per method line and names it resource.method, in the Python layout', () => {
    expect(readPairingSurface(pythonApiMd)).toEqual({
      endpointCount: 2,
      resourceMethods: ['stops.retrieve', 'stops.list'],
    });
  });

  it('reads the Go layout the same way', () => {
    expect(readPairingSurface(goApiMd)).toEqual({
      endpointCount: 1,
      resourceMethods: ['Agency.Get'],
    });
  });

  it('reads no endpoint from an api.md that lists types only', () => {
    expect(readPairingSurface('# Shared Types\n\n```python\nfrom x import Y\n```\n')).toEqual({
      endpointCount: 0,
      resourceMethods: [],
    });
  });
});

describe('the tier C pairing probe over two api.md files', () => {
  const tierCRows = fixtureMatrix.filter((row) => row.tier === FixtureTier.c);
  const tierCRow = tierCRows[0];
  if (tierCRow === undefined) {
    throw new Error('The matrix has no tier C row to probe.');
  }

  it('covers the two OneBusAway rows, the matrix tier C rows', () => {
    expect(tierCRows.map(({ id }) => id)).toEqual([
      'onebusaway-python-1.31.0',
      'onebusaway-go-1.16.0',
    ]);
  });

  it('pairs a fixture whose api.md equals the baseline api.md', () => {
    const outcome = probePairing(
      tierCRow,
      readPairingSurface(pythonApiMd),
      readPairingSurface(pythonApiMd),
    );
    expect(outcome.paired).toBe(true);
    expect(outcome.checksToRun).toEqual(tierCRow.checks);
  });

  it('demotes a fixture whose api.md lacks a baseline method, naming it, and runs no check', () => {
    const stainlexApiMd = pythonApiMd
      .split('\n')
      .filter((line) => !line.includes('>list<'))
      .join('\n');
    const outcome = probePairing(
      tierCRow,
      readPairingSurface(stainlexApiMd),
      readPairingSurface(pythonApiMd),
    );
    expect(outcome.paired).toBe(false);
    expect(outcome.checksToRun).toEqual([]);
    expect(outcome.demotionReason).toBe(
      'endpoint count 1 differs from R0 2; missing from stainlex: stops.list',
    );
  });

  it('records both endpoint counts in the outcome', () => {
    const outcome = probePairing(
      tierCRow,
      readPairingSurface(pythonApiMd),
      readPairingSurface(pythonApiMd),
    );
    expect(outcome.stainlexEndpointCount).toBe(2);
    expect(outcome.r0EndpointCount).toBe(2);
  });

  it('demotes two api.md files that list no endpoints, so nothing is paired on an empty read', () => {
    const outcome = probePairing(
      tierCRow,
      readPairingSurface('# Shared Types\n'),
      readPairingSurface('# Shared Types\n'),
    );
    expect(outcome.paired).toBe(false);
    expect(outcome.demotionReason).toBe(
      'an api.md lists no endpoints (stainlex 0, R0 0), so nothing was compared',
    );
    expect(outcome.checksToRun).toEqual([]);
  });

  it('runs no check for an unpaired tier C row read from its two api.md texts', () => {
    const stainlexApiMd = pythonApiMd
      .split('\n')
      .filter((line) => !line.includes('>list<'))
      .join('\n');
    for (const row of tierCRows) {
      const outcome = probeApiMdPairing(row, stainlexApiMd, pythonApiMd);
      expect(outcome.paired).toBe(false);
      expect(outcome.checksToRun).toEqual([]);
    }
  });
});
