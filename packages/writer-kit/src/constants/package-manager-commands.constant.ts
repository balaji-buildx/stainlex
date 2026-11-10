import { PackageManager } from '@stainlex/sdk-model';

import type { IPackageManagerCommands } from '../interfaces/i-package-manager-commands.js';

/**
 * How each package manager installs dependencies and runs a binary from the SDK's own
 * devDependencies, the two things the repository scripts and the CI workflow need of it (F34).
 *
 * @remarks
 * `pnpm exec` and `npm exec --` run a local binary; Yarn 1 runs it as `yarn <bin>`. `setupSteps`
 * is what a GitHub-hosted runner lacks: `ubuntu-latest` ships Yarn and npm but not pnpm. `runScript`
 * runs a `package.json` script, which `CONTRIBUTING.md` names.
 */
export const packageManagerCommands: Readonly<Record<PackageManager, IPackageManagerCommands>> = {
  [PackageManager.pnpm]: {
    install: 'pnpm install',
    execute: 'pnpm exec',
    runScript: 'pnpm run',
    setupSteps: '      - name: Install pnpm\n        run: npm install --global pnpm\n',
  },
  [PackageManager.yarn]: {
    install: 'yarn install',
    execute: 'yarn',
    runScript: 'yarn',
    setupSteps: '',
  },
  [PackageManager.npm]: {
    install: 'npm install',
    execute: 'npm exec --',
    runScript: 'npm run',
    setupSteps: '',
  },
};
