import type { IRemoteDocument } from './i-remote-document.js';

/**
 * What one spec load shares across its roots: whether remote `$ref` documents may be fetched, what
 * it has fetched so far, and the local files it has tried to read.
 *
 * @remarks
 * Created afresh by every `SpecLoaderService.load` and shared by all of its roots, so each URL is
 * fetched once per run and nothing survives into the next run: under `lint --watch` every rebuild
 * sees a changed remote document.
 */
export interface ISpecLoadScope {
  /** Whether `--allow-remote-refs` was given (D35). */
  allowRemoteRefs: boolean;
  /**
   * Each fetch started, by URL without a fragment. A failed fetch stays as its rejected promise,
   * so a URL that fails is not asked for again.
   */
  fetchesByUrl: Map<string, Promise<IRemoteDocument>>;
  /** The caller's sink: every local file the load tries to read, `/`-separated (`ISpecLoadRequest.readPaths`). */
  readPaths: string[];
}
