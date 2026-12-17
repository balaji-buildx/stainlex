import { DiagnosticSeverity, type IDiagnostic } from '@stainlex/diagnostics';

import type { IPostmanCollection } from '../interfaces/i-postman-collection.js';
import type { IPostmanFolder, TPostmanItem } from '../interfaces/i-postman-folder.js';
import type { IPostmanMergeOutcome } from '../interfaces/i-postman-merge-outcome.js';
import type {
  IPostmanMergeState,
  IPostmanRemoteRequestPlace,
} from '../interfaces/i-postman-merge-state.js';
import type {
  IPostmanRemoteCollection,
  IPostmanRemoteItem,
} from '../interfaces/i-postman-remote-collection.js';
import type { IPostmanVariable } from '../interfaces/i-postman-variable.js';
import { isContainedIn } from './postman-json-comparison.function.js';
import type { PostmanRequestMatchService } from './postman-request-match.service.js';
import type { PostmanRequestMergeService } from './postman-request-merge.service.js';

/**
 * Merges the collection `generate` wrote into the one in the user's Postman workspace, building push's `PUT` body
 * (design 2, §6, PC-12, D162).
 *
 * @remarks
 * Stainlex owns `info.name`, `info.schema`, the collection auth, the generated variables, the folders and the
 * generated requests (`PostmanRequestMergeService` merges each one). The team owns the collection description, the
 * collection scripts and every other variable. Every matched element keeps its remote ID, so a fork sees changed
 * requests rather than every request replaced. A remote request no generated one matches is kept at its place, in a
 * folder kept only for it when its folder is gone, with a `Postman/RequestKept` Warning, unless `--prune` removes it.
 */
export class PostmanCollectionMergeService {
  /**
   * @param requestMatchService - keys each remote request by its `method` and `url.path`.
   * @param requestMergeService - matches and merges each generated request.
   */
  constructor(
    private readonly requestMatchService: PostmanRequestMatchService,
    private readonly requestMergeService: PostmanRequestMergeService,
  ) {}

  /**
   * Builds the collection push sends and the change report.
   *
   * @param local - the collection read from the file `generate` wrote.
   * @param remote - the collection `GET /collections/{id}` returned.
   * @param isPruning - whether `--prune` was given: remote requests no generated one matches are removed, not kept.
   * @returns the `PUT` body, the requests added, changed, removed and kept, the unchanged count, whether the body
   *   changes the remote at all (when not, push sends nothing), and the `Postman/RequestKept` Warnings.
   */
  merge(
    local: IPostmanCollection,
    remote: IPostmanRemoteCollection,
    isPruning: boolean,
  ): IPostmanMergeOutcome {
    const state = this.indexRemote(remote);
    const item = this.mergeItems(local.item, [], state);
    const leftovers = state.remoteRequests.filter(
      (place) => !state.matchedRequests.has(place.item),
    );
    const kept = isPruning ? [] : leftovers;
    for (const place of kept) {
      this.placeKeptRequest(item, place, state);
    }
    const body: IPostmanCollection = {
      ...local,
      info: {
        ...local.info,
        _postman_id: remote.info._postman_id,
        description: remote.info.description ?? local.info.description,
      },
      item,
      event: remote.event,
      variable: this.mergeVariables(local.variable, remote.variable),
    };
    return {
      body,
      added: state.added,
      changed: state.changed,
      removed: isPruning ? leftovers.map(({ item: request }) => request.name ?? '') : [],
      kept: kept.map(({ item: request }) => request.name ?? ''),
      unchangedCount: state.unchangedCount,
      isChanged: this.isChanged(body, remote, state, isPruning && leftovers.length > 0),
      diagnostics: kept.map((place) => this.buildKeptWarning(place)),
    };
  }

  /**
   * Tells whether the body changes the remote: a request added, changed or removed, or anything else the body sets
   * that the remote does not hold (a folder renamed or moved, the auth, a generated variable).
   */
  private isChanged(
    body: IPostmanCollection,
    remote: IPostmanRemoteCollection,
    state: IPostmanMergeState,
    isRemoving: boolean,
  ): boolean {
    const isRequestChanged = state.added.length > 0 || state.changed.length > 0 || isRemoving;
    return isRequestChanged || !isContainedIn(body, remote);
  }

  /** Lists every remote request and folder, before any generated request takes one. */
  private indexRemote(remote: IPostmanRemoteCollection): IPostmanMergeState {
    const state: IPostmanMergeState = {
      remoteRequests: [],
      remoteRequestsByKey: new Map(),
      remoteFoldersByPath: new Map(),
      matchedRequests: new Set(),
      added: [],
      changed: [],
      unchangedCount: 0,
    };
    this.indexRemoteItems(remote.item, [], [], state);
    return state;
  }

  /** Walks one remote list: a folder is indexed by its name path, a request by its key (the first of a key wins). */
  private indexRemoteItems(
    items: readonly IPostmanRemoteItem[],
    folderPath: string[],
    positions: number[],
    state: IPostmanMergeState,
  ): void {
    items.forEach((item, position) => {
      const itemPositions = [...positions, position];
      if (item.item !== undefined) {
        const path = [...folderPath, item.name ?? ''];
        state.remoteFoldersByPath.set(JSON.stringify(path), item);
        this.indexRemoteItems(item.item, path, itemPositions, state);
        return;
      }
      const key = this.requestMatchService.toRequestKey(item.request ?? {});
      state.remoteRequests.push({ item, key, folderPath, positions: itemPositions });
      if (!state.remoteRequestsByKey.has(key)) {
        state.remoteRequestsByKey.set(key, item);
      }
    });
  }

  /** Rebuilds a generated list: each folder takes the ID of the remote folder of its name path, each request merges. */
  private mergeItems(
    items: readonly TPostmanItem[],
    folderPath: string[],
    state: IPostmanMergeState,
  ): TPostmanItem[] {
    return items.map((item) => {
      if (!('item' in item)) {
        return this.requestMergeService.mergeRequest(item, state);
      }
      const path = [...folderPath, item.name ?? ''];
      const remoteFolder = state.remoteFoldersByPath.get(JSON.stringify(path));
      return {
        ...item,
        id: remoteFolder?.id ?? item.id,
        item: this.mergeItems(item.item, path, state),
      };
    });
  }

  /**
   * Puts a kept remote request back at its place: in the folder of its name path, at its remote index (or last when
   * the list is shorter); a folder the generated tree lacks is the remote one, kept only for it.
   */
  private placeKeptRequest(
    body: TPostmanItem[],
    place: IPostmanRemoteRequestPlace,
    state: IPostmanMergeState,
  ): void {
    const siblings = place.folderPath.reduce(
      (items, _name, depth) =>
        this.requireFolder(
          items,
          place.folderPath.slice(0, depth + 1),
          place.positions[depth] ?? items.length,
          state,
        ).item,
      body,
    );
    const { item: request } = place;
    this.insertAt(siblings, place.positions.at(-1) ?? siblings.length, {
      ...request,
      request: request.request ?? {},
    });
  }

  /** Finds the folder of a name path's last name in a list, or creates it from the remote folder of that path. */
  private requireFolder(
    items: TPostmanItem[],
    path: string[],
    position: number,
    state: IPostmanMergeState,
  ): IPostmanFolder {
    const name = path.at(-1);
    const existing = items.find(
      (item): item is IPostmanFolder => 'item' in item && item.name === name,
    );
    if (existing !== undefined) {
      return existing;
    }
    const keptFolder: IPostmanFolder = {
      ...state.remoteFoldersByPath.get(JSON.stringify(path)),
      item: [],
    };
    this.insertAt(items, position, keptFolder);
    return keptFolder;
  }

  private insertAt(items: TPostmanItem[], position: number, item: TPostmanItem): void {
    items.splice(Math.min(position, items.length), 0, item);
  }

  /** The generated variables (`baseUrl`, the server variables), then every remote variable of another key. */
  private mergeVariables(
    generated: readonly IPostmanVariable[] | undefined,
    remote: readonly IPostmanVariable[] | undefined,
  ): IPostmanVariable[] | undefined {
    const generatedKeys = new Set((generated ?? []).map(({ key }) => key));
    const teamVariables = (remote ?? []).filter(({ key }) => !generatedKeys.has(key));
    if (generated === undefined && teamVariables.length === 0) {
      return undefined;
    }
    return [...(generated ?? []), ...teamVariables];
  }

  private buildKeptWarning(place: IPostmanRemoteRequestPlace): IDiagnostic {
    return {
      code: 'Postman/RequestKept',
      severity: DiagnosticSeverity.warning,
      message: `The remote request "${place.item.name ?? ''}" (${place.key}) matches no generated request; it is kept. Push with --prune to remove it.`,
      location: { spec: null, config: null, surface: null },
      target: null,
      fix: null,
    };
  }
}
