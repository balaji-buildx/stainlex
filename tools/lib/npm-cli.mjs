// Where the npm that ships with the running Node lives, so every caller runs npm the same way:
// `process.execPath npm-cli.js`, never through a shell. Windows installs `npm` as a `.cmd` shim,
// which Node starts only through one. Shared by the CLI's `pack-cli.mjs` and the registry fakes'
// specs, so there is one locator to keep right.

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Finds npm's CLI script beside the Node running this process: `node_modules/npm` next to the
 * executable (Windows, nvm4w) or `../lib/node_modules/npm` (Linux and macOS installs).
 *
 * @returns {string} the absolute path of `npm-cli.js`
 * @throws {Error} when this Node has no npm beside it
 */
export function findNpmCli() {
  const nodeDirectory = dirname(process.execPath);
  const candidates = [
    join(nodeDirectory, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(nodeDirectory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (found === undefined) {
    throw new Error(`npm-cli.js is in none of: ${candidates.join(', ')}`);
  }
  return found;
}
