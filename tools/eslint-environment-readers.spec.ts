import { fileURLToPath } from 'node:url';
import { ESLint, Linter } from 'eslint';
import { describe, expect, it } from 'vitest';

const repositoryRoot = fileURLToPath(new URL('..', import.meta.url));
const environmentRule = 'no-restricted-properties';

/** A module that reads one variable straight from the process environment. */
const environmentReader = 'export const bucket = process.env.STAINLEX_MONITOR_BUCKET;\n';

/** Narrows what `calculateConfigForFile` resolves (typed `any`) to the configuration object it is. */
function isLinterConfig(value: unknown): value is Linter.Config {
  return typeof value === 'object' && value !== null;
}

/**
 * Lints `environmentReader` with the environment rule exactly as the repository's ESLint configuration sets it for
 * `path`.
 *
 * @remarks
 * The configuration is resolved for the path, and only that one rule runs, under a plain parser: the type-aware rules
 * of the strict tier need the file on disk inside a tsconfig, which a path that does not exist yet is not.
 *
 * @param path - the repository-relative path the text is linted as.
 * @returns the messages of the environment rule.
 */
async function lintEnvironmentReaderAt(path: string): Promise<string[]> {
  const filePath = `${repositoryRoot}${path}`;
  const config: unknown = await new ESLint({ cwd: repositoryRoot }).calculateConfigForFile(
    filePath,
  );
  const ruleEntry = isLinterConfig(config) ? config.rules?.[environmentRule] : undefined;
  expect(ruleEntry).toBeDefined();
  const messages = new Linter().verify(
    environmentReader,
    {
      files: ['**/*.ts'],
      languageOptions: { sourceType: 'module' },
      rules: { [environmentRule]: ruleEntry },
    },
    filePath,
  );
  return messages.map((message) => message.message);
}

describe('the allowed direct environment readers', () => {
  it('refuses process.env in any monitor-runners file but process.runner-environment.ts', async () => {
    const allowed = await lintEnvironmentReaderAt(
      'packages/monitor-runners/src/services/process.runner-environment.ts',
    );
    const entry = await lintEnvironmentReaderAt('packages/monitor-runners/src/aws-lambda.entry.ts');
    const otherAdapter = await lintEnvironmentReaderAt(
      'packages/monitor-runners/src/services/worker-binding.runner-environment.ts',
    );

    expect(allowed).toEqual([]);
    expect(entry).toHaveLength(1);
    expect(entry[0]).toContain('never process.env directly');
    expect(otherAdapter).toHaveLength(1);
  });
});
