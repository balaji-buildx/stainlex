import type { IClientModel } from '../interfaces/i-client-model.js';
import type { IMethodModel } from '../interfaces/i-method-model.js';
import type { IResourceModel } from '../interfaces/i-resource-model.js';
import type { ISdkClientDefaultReader } from '../interfaces/i-sdk-client-default-reader.js';
import type { ISdkDefaultChange } from '../interfaces/i-sdk-default-change.js';
import type { ISdkDiffPair } from '../interfaces/i-sdk-diff-pair.js';
import type { ISdkKeyedMethod } from '../interfaces/i-sdk-keyed-method.js';
import type { ISdkMethodChange } from '../interfaces/i-sdk-method-change.js';
import type { ISdkMethodDefaultReader } from '../interfaces/i-sdk-method-default-reader.js';
import type { ISdkMethodEntry } from '../interfaces/i-sdk-method-entry.js';
import type { ISdkModel } from '../interfaces/i-sdk-model.js';
import type { ISdkModelDiff } from '../interfaces/i-sdk-model-diff.js';

/** The subject of a default that belongs to the client, not to one method. */
const clientSubject = 'client';

/** The method key prefix of the methods on the client itself (`resources.$client`). */
const clientMethodPrefix = '$client';

/**
 * The `IMethodModel` fields a method diff leaves out: the config key is the method's address, not
 * its content, and the defaults have their own list.
 */
const methodFieldsNotCompared: ReadonlyArray<keyof IMethodModel> = [
  'configKeyPath',
  'requestDefaults',
];

/** The client-wide defaults, each with the model value it reads and the config key it comes from. */
const clientDefaultReaders: readonly ISdkClientDefaultReader[] = [
  {
    field: 'timeoutMs',
    configKeyPath: 'client_settings.default_timeout',
    read: (client) => client.timeoutMs,
  },
  {
    field: 'retryPolicy.maxRetries',
    configKeyPath: 'client_settings.default_retries',
    read: (client) => client.retryPolicy.maxRetries,
  },
  {
    field: 'retryPolicy.initialDelayMs',
    configKeyPath: 'client_settings.default_retries',
    read: (client) => client.retryPolicy.initialDelayMs,
  },
  {
    field: 'retryPolicy.maxDelayMs',
    configKeyPath: 'client_settings.default_retries',
    read: (client) => client.retryPolicy.maxDelayMs,
  },
];

/** The per-method defaults, each with the model value it reads and its `default_request_options` key. */
const methodDefaultReaders: readonly ISdkMethodDefaultReader[] = [
  {
    field: 'timeoutMs',
    optionKey: 'timeout',
    read: (method) => method.requestDefaults?.timeoutMs ?? null,
  },
  {
    field: 'maxRetries',
    optionKey: 'max_retries',
    read: (method) => method.requestDefaults?.maxRetries ?? null,
  },
];

/**
 * Compares two strings by UTF-16 code unit, so the order never depends on a locale (P3).
 *
 * @param left - the first string.
 * @param right - the second string.
 * @returns a negative number, zero or a positive number.
 */
export function compareOrdinal(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  return left < right ? -1 : 1;
}

/**
 * Pairs two keyed method lists by key, sorted in ordinal order of the key.
 *
 * @param bases - the base side's methods; keys are unique within one side.
 * @param heads - the head side's methods.
 * @returns each key with its method on each side.
 */
function pairByKey(
  bases: readonly ISdkKeyedMethod[],
  heads: readonly ISdkKeyedMethod[],
): Array<ISdkDiffPair<IMethodModel>> {
  const baseByKey = new Map(bases.map(({ key, method }) => [key, method]));
  const headByKey = new Map(heads.map(({ key, method }) => [key, method]));
  return [...new Set([...baseByKey.keys(), ...headByKey.keys()])]
    .sort(compareOrdinal)
    .map((key) => ({ key, base: baseByKey.get(key), head: headByKey.get(key) }));
}

/**
 * Lists a resource tree's methods with their keys, depth first.
 *
 * @param resources - sibling resources.
 * @param parentKey - the dotted key of their parent; empty at the top.
 * @returns every method of the tree.
 */
function listResourceMethods(
  resources: readonly IResourceModel[],
  parentKey: string,
): ISdkKeyedMethod[] {
  return resources.flatMap((resource) => {
    const resourceKey = parentKey === '' ? resource.name : `${parentKey}.${resource.name}`;
    return [
      ...resource.methods.map((method) => ({ key: `${resourceKey}.${method.name}`, method })),
      ...listResourceMethods(resource.subresources, resourceKey),
    ];
  });
}

/**
 * Lists every method of a model with its key: the client's own, then the resource tree's.
 *
 * @param model - the SDK model.
 * @returns the keyed methods.
 */
function listMethods(model: ISdkModel): ISdkKeyedMethod[] {
  return [
    ...model.client.methods.map((method) => ({
      key: `${clientMethodPrefix}.${method.name}`,
      method,
    })),
    ...listResourceMethods(model.resources, ''),
  ];
}

/**
 * Lists the fields of a method that differ, by their JSON text. A field present on one side only
 * differs, so the union of both sides' fields is compared.
 *
 * @param base - the base method.
 * @param head - the head method.
 * @returns the differing field names, in ordinal order.
 */
function listChangedFields(base: IMethodModel, head: IMethodModel): string[] {
  const baseFields = new Map(Object.entries(base));
  const headFields = new Map(Object.entries(head));
  return [...new Set([...baseFields.keys(), ...headFields.keys()])]
    .filter(
      (field) =>
        !methodFieldsNotCompared.some((skipped) => skipped === field) &&
        JSON.stringify(baseFields.get(field)) !== JSON.stringify(headFields.get(field)),
    )
    .sort(compareOrdinal);
}

/**
 * Compares two SDK models: which methods were added, removed or changed, and which timeout and
 * retry defaults moved, each with the config key responsible (F41, M6 design §3.3 attribution).
 *
 * @remarks
 * The config key comes from `IMethodModel.configKeyPath`, which the builder records from the key
 * tokens the method was declared at; it is `null` when the model has no config key for the method.
 * A client-wide default names the real `client_settings` key it is read from. Output is sorted in
 * ordinal order and depends on nothing but the two models (P3). The pairing is written here rather
 * than taken from `@stainlex/surface`'s `pairByKey`, because `sdk-model` may depend only on
 * `config`, `openapi` and `diagnostics` (architecture v2).
 */
export class SdkModelDiffService {
  /**
   * Diffs two SDK models.
   *
   * @param base - the earlier model.
   * @param head - the later model.
   * @returns the added, removed and changed methods and the changed defaults.
   */
  diff(base: ISdkModel, head: ISdkModel): ISdkModelDiff {
    const pairs = pairByKey(listMethods(base), listMethods(head));
    return {
      addedMethods: pairs.flatMap(({ key, base: before, head: after }) =>
        before === undefined && after !== undefined ? [this.toEntry(key, after)] : [],
      ),
      removedMethods: pairs.flatMap(({ key, base: before, head: after }) =>
        before !== undefined && after === undefined ? [this.toEntry(key, before)] : [],
      ),
      changedMethods: pairs.flatMap(({ key, base: before, head: after }) =>
        before !== undefined && after !== undefined ? this.toChange(key, before, after) : [],
      ),
      changedDefaults: [
        ...this.diffClientDefaults(base.client, head.client),
        ...pairs.flatMap(({ key, base: before, head: after }) =>
          before !== undefined && after !== undefined
            ? this.diffMethodDefaults(key, before, after)
            : [],
        ),
      ],
    };
  }

  /**
   * Names one added or removed method with the config key it is declared at.
   *
   * @param key - the method's key across models.
   * @param method - the method, from the only side that has it.
   * @returns the entry; its `configKeyPath` is `null` when the model records none.
   */
  private toEntry(key: string, method: IMethodModel): ISdkMethodEntry {
    return { methodKey: key, configKeyPath: method.configKeyPath };
  }

  /**
   * Lists the change of a method present on both sides.
   *
   * @param key - the method's key across models.
   * @param base - the method on the base side.
   * @param head - the method on the head side; its config key is the one reported.
   * @returns one change naming the differing fields, or none when the two models are equal.
   */
  private toChange(key: string, base: IMethodModel, head: IMethodModel): ISdkMethodChange[] {
    const changedFields = listChangedFields(base, head);
    return changedFields.length === 0
      ? []
      : [{ methodKey: key, configKeyPath: head.configKeyPath, changedFields }];
  }

  /**
   * Lists the client-wide timeout and retry defaults that differ.
   *
   * @param base - the base client.
   * @param head - the head client.
   * @returns one change per differing default, in the fixed order of the readers, each naming the
   *   `client_settings` key it is read from.
   */
  private diffClientDefaults(base: IClientModel, head: IClientModel): ISdkDefaultChange[] {
    return clientDefaultReaders.flatMap(({ field, configKeyPath, read }) =>
      read(base) === read(head)
        ? []
        : [
            {
              subject: clientSubject,
              field,
              baseValue: read(base),
              headValue: read(head),
              configKeyPath,
            },
          ],
    );
  }

  /**
   * Lists a method's own timeout and retries that differ.
   *
   * @param key - the method's key across models.
   * @param base - the method on the base side.
   * @param head - the method on the head side.
   * @returns one change per differing default, in the fixed order of the readers; its
   *   `configKeyPath` is the head method's `default_request_options` key, or `null` when the head
   *   method has no config key.
   */
  private diffMethodDefaults(
    key: string,
    base: IMethodModel,
    head: IMethodModel,
  ): ISdkDefaultChange[] {
    return methodDefaultReaders.flatMap(({ field, optionKey, read }) =>
      read(base) === read(head)
        ? []
        : [
            {
              subject: key,
              field,
              baseValue: read(base),
              headValue: read(head),
              configKeyPath:
                head.configKeyPath === null
                  ? null
                  : `${head.configKeyPath}.default_request_options.${optionKey}`,
            },
          ],
    );
  }
}
