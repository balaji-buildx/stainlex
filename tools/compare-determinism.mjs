#!/usr/bin/env node
// Diffs two `determinism-<os>.json` manifests (see `tools/hash-build-output.mjs`) and prints the
// first diverging paths with both hashes. Exit 1 on any divergence, 2 on bad usage.
//
// Usage: node tools/compare-determinism.mjs <first.json> <second.json>

import { readFileSync } from 'node:fs';
import process from 'node:process';
import { compareManifests } from '../test/support/compare-manifests.mts';
import { parseDeterminismManifest } from '../test/support/determinism-checks.mts';

/** How many divergences are printed; the count of the rest is still reported. */
const limit = 50;

const [firstPath, secondPath] = process.argv.slice(2);

if (firstPath === undefined || secondPath === undefined) {
  console.error('Usage: node tools/compare-determinism.mjs <first.json> <second.json>');
  process.exit(2);
}

const divergences = compareManifests(
  parseDeterminismManifest(firstPath, readFileSync(firstPath, 'utf8')),
  parseDeterminismManifest(secondPath, readFileSync(secondPath, 'utf8')),
);

if (divergences.length === 0) {
  console.log(`${firstPath} and ${secondPath} are identical.`);
} else {
  console.error(`${divergences.length} divergence(s) between ${firstPath} and ${secondPath}:`);
  for (const divergence of divergences.slice(0, limit)) {
    const where = divergence.path === '' ? '(whole fixture)' : divergence.path;
    console.error(
      `  ${divergence.kind}  ${divergence.fixture}  ${where}\n    first:  ${divergence.firstHash}\n    second: ${divergence.secondHash}`,
    );
  }
  if (divergences.length > limit) {
    console.error(`  ... and ${divergences.length - limit} more.`);
  }
  process.exit(1);
}
