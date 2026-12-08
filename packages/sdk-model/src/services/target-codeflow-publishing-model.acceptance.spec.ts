import { describe, expect, it } from 'vitest';

import { buildInlineSdkModel, type IInlineBuild } from './sdk-model-build.spec-support.js';

const specYaml = [
  'openapi: 3.0.3',
  'info: { title: Cards, version: 1.0.0 }',
  'paths:',
  '  /cards:',
  '    get:',
  "      responses: { '204': { description: ok } }",
  '',
].join('\n');

/**
 * Builds the SDK model of a config that publishes TypeScript to npm (a token) and Python to PyPI
 * (OIDC, on uv), with the given `codeflow` lines.
 *
 * @param codeflowLines - the lines under `codeflow`, each indented two spaces.
 * @param pypiSettings - the `publish.pypi` value.
 * @returns the model and every finding.
 */
function buildWithCodeflow(
  codeflowLines: readonly string[],
  pypiSettings = '{ auth_method: oidc, release_environment: pypi-env }',
): Promise<IInlineBuild> {
  const configYaml = [
    'organization: { name: acme }',
    'environments: { production: https://api.acme.example }',
    'codeflow:',
    ...codeflowLines,
    'targets:',
    '  typescript:',
    '    package_name: acme',
    '    publish: { npm: true }',
    '  python:',
    '    package_name: acme',
    '    options: { use_uv: true }',
    `    publish: { pypi: ${pypiSettings} }`,
    'resources:',
    '  cards:',
    '    methods:',
    '      list: get /cards',
    '',
  ].join('\n');
  return buildInlineSdkModel(specYaml, configYaml, ['typescript', 'python']);
}

/** Lists each package's registries as `target:registry:environment`. */
function listEnvironments(build: IInlineBuild): string[] {
  return build.model.targetPackages.flatMap(({ target, registries }) =>
    registries.map(
      ({ registry, releaseEnvironment }) => `${target}:${registry}:${releaseEnvironment}`,
    ),
  );
}

describe('codeflow.publish_packages and codeflow.release_environment (F39, task 582)', () => {
  it('publish_packages: false publishes to no registry, so no finding is raised either', async () => {
    const build = await buildWithCodeflow(['  publish_packages: false'], 'true');

    expect(listEnvironments(build)).toEqual([]);
    expect(build.diagnostics.map(({ code }) => code)).not.toContain(
      'TypeScript/PublishingWithoutOIDC',
    );
    expect(build.diagnostics.map(({ code }) => code)).not.toContain('Python/PublishingWithoutOIDC');
  });

  it.each([[['  publish_packages: true']], [['  detect_breaking_changes: false']]])(
    'codeflow %j leaves the registries as the targets set them',
    async (codeflowLines) => {
      const build = await buildWithCodeflow(codeflowLines);

      expect(listEnvironments(build)).toEqual(['typescript:npm:null', 'python:pypi:pypi-env']);
    },
  );

  it('release_environment is the default for a registry that names none; a registry keeps its own', async () => {
    const build = await buildWithCodeflow(['  release_environment: production-release']);

    expect(listEnvironments(build)).toEqual([
      'typescript:npm:production-release',
      'python:pypi:pypi-env',
    ]);
  });
});
