import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { IFakeGoProxy, IGoProxyFromTagRequest } from './interfaces/i-registry-fakes.js';
import { notFoundReply, startRegistryServer } from './registry-fake-server.mts';
import { runGit } from './registry-tool-runner.mts';

/**
 * Puts one tagged module version into a Go module proxy directory.
 *
 * @param proxyRoot - the proxy directory; module files go under `<root>/<module path>/@v/`.
 * @param request - the repository, module path and tag.
 * @throws Error when the tag is not in the repository, or the repository has no `go.mod` at it.
 * @remarks
 * The layout is the one spike 554 proved `go get` accepts: `<tag>.info` (`Version` and `Time`, the
 * tagged commit's time), `<tag>.mod` (`go.mod` at the tag), `<tag>.zip` (`git archive` of the tag under
 * the `<module>@<tag>/` prefix) and `list` (one version per line, in the order added). Adding a tag
 * twice rewrites its files and keeps `list` as it was. Every `git` call runs with an isolated
 * environment.
 */
export async function addGoModuleFromTag(
  proxyRoot: string,
  request: IGoProxyFromTagRequest,
): Promise<void> {
  const { repositoryDirectory, modulePath, tag } = request;
  const versionDirectory = join(proxyRoot, ...modulePath.split('/'), '@v');
  mkdirSync(versionDirectory, { recursive: true });
  const archivePath = join(versionDirectory, `${tag}.zip`);
  const archiveArgs = ['archive', '--format=zip', `--prefix=${modulePath}@${tag}/`, '-o'];
  await runGit(repositoryDirectory, [...archiveArgs, archivePath, tag]);
  const goMod = await runGit(repositoryDirectory, ['show', `${tag}:go.mod`]);
  const committed = await runGit(repositoryDirectory, ['log', '-1', '--format=%cI', tag]);
  writeFileSync(join(versionDirectory, `${tag}.mod`), goMod.stdout);
  writeFileSync(
    join(versionDirectory, `${tag}.info`),
    JSON.stringify({ Version: tag, Time: committed.stdout.trim() }),
  );
  const listPath = join(versionDirectory, 'list');
  const listed = existsSync(listPath) ? readFileSync(listPath, 'utf8').split('\n') : [];
  const versions = [...new Set([...listed.filter((line) => line !== ''), tag])];
  writeFileSync(listPath, `${versions.join('\n')}\n`);
}

/**
 * Serves a Go module proxy directory over HTTP on `127.0.0.1`, recording each request.
 *
 * @param proxyRoot - a directory {@link addGoModuleFromTag} wrote into.
 * @returns the started fake; `proxyUrl` is the `GOPROXY` value.
 * @remarks
 * Serving the directory, rather than pointing `GOPROXY` at a `file://` URL as spike 554 did, is what
 * lets a spec see which files `go get` fetched. A path outside the directory, or a file it does not
 * hold, is `404`; the Go tool reads that as "version not here".
 */
export async function startFakeGoProxy(proxyRoot: string): Promise<IFakeGoProxy> {
  const registry = await startRegistryServer((method, target) => {
    const segments = decodeURIComponent(target.split('?')[0] ?? '')
      .split('/')
      .filter((segment) => segment !== '');
    const filePath = join(proxyRoot, ...segments);
    if (method !== 'GET' || segments.includes('..') || !existsSync(filePath)) {
      return notFoundReply;
    }
    const isZip = filePath.endsWith('.zip');
    return {
      status: 200,
      contentType: isZip ? 'application/zip' : 'text/plain',
      body: readFileSync(filePath),
    };
  });
  return { ...registry, proxyUrl: registry.origin };
}
