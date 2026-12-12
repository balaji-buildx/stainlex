import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

/**
 * The "Run your monitor off your production cloud" page (F48, M16 task 1051): every provider figure on it names its
 * source, a design section or a raw 12 row, or says it is UNCONFIRMED.
 */

const pagePath = fileURLToPath(
  new URL('../../docs/agents/monitor-off-production-cloud.md', import.meta.url),
);
const page = readFileSync(pagePath, 'utf8');

/** A number with a price, a size, a time or a count unit: what counts as a figure. */
const figurePattern =
  /\$\d|\d[\d,.]*\s?(?:MB|MiB|GiB|GB-s|vCPU-seconds|ms|s of CPU|s CPU|million|minutes|seconds|%)(?![A-Za-z])|\b\d[\d,]*\s+(?:runs|rows|jobs|requests|outbound)\b/u;

/** What a figure may cite. */
const sourcePattern = /design §\d|raw 12 G\d+|UNCONFIRMED|cloudflare-workers\.acceptance\.spec/u;

/** The page's prose units outside fenced blocks and front matter: each table row, list item and paragraph. */
function proseUnits(text: string): string[] {
  const marker = '`'.repeat(3);
  const withoutFences = text
    .replace(new RegExp(`^${marker}[\\s\\S]*?^${marker}$`, 'gmu'), '')
    .replace(/^---\n[\s\S]*?\n---\n/u, '');
  const units: string[] = [];
  for (const block of withoutFences.split(/\n\s*\n/u)) {
    for (const line of block.split('\n')) {
      const startsUnit = /^(?:\||- |\d+\. )/u.test(line) || units.length === 0;
      const isBlockStart = line === block.split('\n')[0];
      if (startsUnit || isBlockStart) {
        units.push(line);
      } else {
        units[units.length - 1] += ` ${line.trim()}`;
      }
    }
  }
  return units;
}

describe('the off-production-cloud page (F48, task 1051)', () => {
  it('cites a source or UNCONFIRMED for every provider figure', () => {
    const figures = proseUnits(page).filter((unit) => figurePattern.test(unit));
    expect(figures.length).toBeGreaterThan(20);
    const uncited = figures.filter((unit) => !sourcePattern.test(unit));
    expect(uncited).toEqual([]);
  });

  it('names every serverless --target and the unit-of-run commands', () => {
    for (const command of [
      'monitor bundle --target aws-lambda',
      'monitor bundle --target cloudflare-workers',
      'monitor init --target gcp-cloud-run',
      'monitor serve',
    ]) {
      expect(page).toContain(command);
    }
  });
});
