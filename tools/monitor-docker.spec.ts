import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const repositoryRoot = join(import.meta.dirname, '..');

/**
 * Reads a repository file as text.
 *
 * @param relativePath - the path from the repository root.
 * @returns the file's text.
 */
function readRepositoryFile(relativePath: string): string {
  return readFileSync(join(repositoryRoot, relativePath), 'utf8');
}

const dockerfile = readRepositoryFile('docker/monitor/Dockerfile');
const compose = readRepositoryFile('docker/monitor/compose.example.yml');
const dockerIgnore = readRepositoryFile('.dockerignore');

/** The Dockerfile's instruction lines: comments and blank lines dropped. */
const dockerfileInstructions = dockerfile
  .split('\n')
  .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'))
  .join('\n');

describe('the monitor daemon image files', () => {
  it('runs the daemon with the state on /state', () => {
    expect(dockerfileInstructions).toContain('VOLUME /state');
    expect(dockerfileInstructions).toContain(
      'ENTRYPOINT ["node", "/app/apps/cli/dist/main.js", "monitor", "daemon", "--state", "/state/state.json"]',
    );
  });

  it('takes the Deno version from the pins', () => {
    expect(dockerfileInstructions).toContain(
      'COPY packages/monitor/src/constants/deno-pins.constant.ts',
    );
    expect(dockerfileInstructions).toContain('seed.releaseUrl');
    expect(dockerfileInstructions).toContain('linux.sha256');
    expect(dockerfileInstructions).not.toMatch(/\bdeno[-@ /]v?\d+\.\d+\.\d+/u);
    expect(dockerfileInstructions).toContain(
      'COPY --chown=node:node .cache/deno-dir /opt/deno-dir',
    );
    expect(dockerfileInstructions).toContain('DENO_DIR=/opt/deno-dir');
    expect(dockerfileInstructions).toContain('STAINLEX_DENO_DIR=/opt/deno-dir');
  });

  it('runs as a non-root user', () => {
    const userLines = dockerfileInstructions.split('\n').filter((line) => line.startsWith('USER '));
    expect(userLines.at(-1)).toBe('USER node');
  });

  it('pins the base image to a version tag, never latest', () => {
    const baseImages = [
      ...dockerfileInstructions.matchAll(/^FROM (?:--platform=\S+ )?(\S+)/gmu),
    ].map((match) => match[1] ?? '');
    expect(baseImages.length).toBeGreaterThan(0);
    for (const image of baseImages) {
      expect(image).toMatch(/^node:\d+\.\d+\.\d+-/u);
    }
  });

  it('copies the sandbox shim and the templates', () => {
    // Both ride along in the whole /app copy; the build stage must not exclude either from the context.
    expect(dockerfileInstructions).toContain('COPY . .');
    expect(dockerfileInstructions).toContain('COPY --from=build --chown=node:node /app /app');
    expect(dockerfile).toContain('packages/monitor/sandbox/runscope-shim.ts');
    expect(dockerfile).toContain('packages/monitor/templates/');
    expect(dockerIgnore).not.toMatch(/^\/?packages\/monitor\/(sandbox|templates)/mu);
    expect(readRepositoryFile('packages/monitor/sandbox/runscope-shim.ts')).not.toBe('');
  });

  it('bakes no secret or .env into the image', () => {
    expect(dockerIgnore).toMatch(/^\.env\*$/mu);
    expect(dockerIgnore).toContain('node_modules');
    expect(dockerIgnore).toContain('.cache/*');
    expect(dockerIgnore).toContain('!.cache/deno-dir');
    expect(dockerfileInstructions).not.toMatch(
      /\bENV\b[^\n]*(WEBHOOK|TOKEN|SECRET|PASSWORD|KEY)/iu,
    );
    expect(dockerfileInstructions).not.toMatch(
      /\bARG\b[^\n]*(WEBHOOK|TOKEN|SECRET|PASSWORD|KEY)/iu,
    );
    expect(dockerfileInstructions).not.toMatch(/COPY[^\n]*\.env/u);
    expect(compose).toContain('env_file:');
    expect(compose).not.toMatch(/https:\/\/hooks\.slack\.com/u);
  });

  it('restarts unless stopped in the compose example', () => {
    expect(compose).toMatch(/^\s+restart: unless-stopped$/mu);
    expect(compose).toContain('monitor-state:/state');
  });

  it('pins every stage and the compose service to linux/amd64', () => {
    const fromLines = dockerfileInstructions.split('\n').filter((line) => line.startsWith('FROM '));
    expect(fromLines.length).toBeGreaterThan(0);
    for (const line of fromLines) {
      expect(line).toMatch(/^FROM --platform=linux\/amd64 /u);
    }
    expect(compose).toMatch(/^\s+platform: linux\/amd64$/mu);
  });
});

const cloudRunDockerfile = readRepositoryFile(
  'packages/monitor/templates/gcp-Dockerfile.cloud-run',
);

/** The Cloud Run Dockerfile's instruction lines: comments and blank lines dropped. */
const cloudRunInstructions = cloudRunDockerfile
  .split('\n')
  .filter((line) => line.trim() !== '' && !line.trimStart().startsWith('#'))
  .join('\n');

describe('the Cloud Run image template', () => {
  it('derives from the monitor image and adds the checks', () => {
    expect(cloudRunInstructions).toContain('FROM stainlex-monitor\n');
    expect(cloudRunInstructions).toContain('COPY --chown=node:node monitors /work/monitors');
  });

  it('starts monitor serve with the variables expanded', () => {
    expect(cloudRunInstructions).toContain(
      'ENTRYPOINT ["sh", "-c", "exec node /app/apps/cli/dist/main.js monitor serve --state \\"$STAINLEX_MONITOR_STATE\\" --report-prefix \\"$STAINLEX_MONITOR_REPORTS\\""]',
    );
    expect(cloudRunInstructions.match(/^ENTRYPOINT /gmu)).toHaveLength(1);
  });

  it('bakes no secret and sets no port', () => {
    expect(cloudRunInstructions).not.toMatch(/\b(ENV|ARG|EXPOSE)\b/u);
  });
});
