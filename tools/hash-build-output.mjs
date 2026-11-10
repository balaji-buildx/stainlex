#!/usr/bin/env node
// Builds a fixed list of fixtures with the built CLI and writes `determinism-<os>.json`: per fixture,
// a tree hash and a POSIX-path -> SHA-256 map of the SDK the build wrote. CI runs this on each
// operating system and `tools/compare-determinism.mjs` diffs the results (P3: same input, same bytes,
// on every machine).
//
// Nothing machine-specific reaches the manifest: no absolute path, timestamp or OS name (the OS is
// only in the file name). A divergence is a writer bug and is fixed in the writer, never by
// excluding a file here.
//
// Needs `pnpm build` first (it runs `apps/cli/dist/main.js`). Each fixture is copied to a scratch
// directory outside the repository, laid out as `<scratch>/<fixture>/fixtures/<fixture>` so the
// conformance fixtures' `../../.fixtures/<name>/sdk` output also lands in scratch.
//
// Usage: node tools/hash-build-output.mjs [--out <directory>] [--os <label>]
//   --out  where `determinism-<os>.json` is written (default: the current directory)
//   --os   the label in the file name (default: `process.platform`)

import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { buildTreeManifest } from '../test/support/tree-manifest.mts';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const cliPath = join(repositoryRoot, 'apps/cli/dist/main.js');
const conformanceFixtures = join(repositoryRoot, 'packages/conformance/fixtures');
/** The CLI's JSON document for a fixture is a few KB; this is generous, never silently truncating. */
const cliOutputLimitBytes = 64 * 1024 * 1024;
const cliTimeoutMs = 240_000;

/**
 * The fixtures whose built SDK is hashed, in a fixed order.
 * `test/fixtures/openapi/remote*` is left out on purpose: it reads the network.
 *
 * @returns {{ name: string, directory: string }[]} each fixture's manifest key and source directory
 */
function listFixtures() {
  const fixed = ['acme/m0', 'acme/m1', 'readme', 'endpoints-30'].map((name) => ({
    name,
    directory: join(repositoryRoot, 'test/fixtures', name),
  }));
  const conformance = readdirSync(conformanceFixtures, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .map((name) => ({ name: `conformance/${name}`, directory: join(conformanceFixtures, name) }));
  return [...fixed, ...conformance];
}

/**
 * Reads one `--flag value` pair from the command line.
 *
 * @param {string} flag the flag, such as `--out`
 * @param {string} fallback the value when the flag is absent
 * @returns {string} the flag's value
 */
function readFlag(flag, fallback) {
  const index = process.argv.indexOf(flag);
  if (index === -1) {
    return fallback;
  }
  const value = process.argv[index + 1];
  if (value === undefined) {
    console.error(`${flag} needs a value.`);
    process.exit(2);
  }
  return value;
}

/**
 * Builds one fixture in a scratch copy and hashes the SDK the CLI reports writing.
 *
 * @param {{ name: string, directory: string }} fixture the fixture
 * @param {string} scratchRoot a directory to build in
 * @returns {{ treeHash: string, files: Record<string, string> }} the SDK's manifest
 */
function buildFixture(fixture, scratchRoot) {
  const slug = fixture.name.replaceAll('/', '-');
  const workingDirectory = join(scratchRoot, slug, 'fixtures', slug);
  mkdirSync(workingDirectory, { recursive: true });
  cpSync(fixture.directory, workingDirectory, { recursive: true });

  const run = spawnSync(process.execPath, [cliPath, 'build', '--skip-tests', '--format', 'json'], {
    cwd: workingDirectory,
    encoding: 'utf8',
    maxBuffer: cliOutputLimitBytes,
    timeout: cliTimeoutMs,
  });
  // A non-zero exit is not a failed build: `readme` reports error-severity `Config/NotYetHonoured`
  // findings and still writes its SDK (the e2e suites accept that too). What matters is that the CLI
  // wrote exactly one target and none failed.
  let report;
  try {
    report = JSON.parse(run.stdout);
  } catch {
    throw new Error(`${fixture.name}: no JSON result (exit ${run.status}).
${run.stdout}${run.stderr}`);
  }
  if (report.writtenTargets.length !== 1 || report.failedTargets.length !== 0) {
    throw new Error(`${fixture.name}: the build did not write exactly one target.
${run.stdout}`);
  }
  return buildTreeManifest(resolve(workingDirectory, report.writtenTargets[0].outputPath));
}

const outDirectory = resolve(readFlag('--out', process.cwd()));
const osLabel = readFlag('--os', process.platform);
const scratchRoot = mkdtempSync(join(tmpdir(), 'stainlex-determinism-'));

try {
  const fixtures = {};
  for (const fixture of listFixtures()) {
    fixtures[fixture.name] = buildFixture(fixture, scratchRoot);
  }
  mkdirSync(outDirectory, { recursive: true });
  const manifestPath = join(outDirectory, `determinism-${osLabel}.json`);
  writeFileSync(manifestPath, `${JSON.stringify({ fixtures }, null, 2)}\n`);
  console.log(`wrote ${manifestPath} (${Object.keys(fixtures).length} fixtures)`);
} finally {
  rmSync(scratchRoot, { recursive: true, force: true });
}
