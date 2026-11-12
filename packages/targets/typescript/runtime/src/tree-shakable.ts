// Written fresh (G20) to the public shape of `src/tree-shakable.ts` in Stainless-generated SDKs with
// tree shaking on: the same 102 lines, apart from the client name, in cloudflare/cloudflare-typescript
// `ce6485a4`, togethercomputer/together-typescript `77acf0e5`, beeper desktop-api-js `981b2579`,
// hubspot-sdk-typescript `4a7b39c0` and cjavdev/believe-typescript `e335bef3` (banner on every one,
// bot codegen commit for believe; admission clause (a), M5c task 507). The names and signatures are
// `src/tree-shakable.ts:1-102@e335bef`; the body is stainlex's own. Departures: `hasOwn` is not used
// (the runtime's `internal/utils/values.ts` has none, so own properties are read directly), and the
// constraint `MaybeResource`, a recursive index signature, is `object`, which this repository's
// lint allows.
import { BaseStainlexClient, type ClientOptions } from './client';
import { APIResource } from './core/resource';

/** A client that has the resources `T` and no others. */
export type PartialStainlexClient<T extends object> = BaseStainlexClient & T;

/** How a resource class is constructed: by the client it hangs on. */
type ResourceConstructor = new (client: BaseStainlexClient) => APIResource;

type InferClientStructure<T extends ReadonlyArray<typeof APIResource>> =
  SimplifyResources<UnionToIntersection<ResourcePath<T[number]>>> extends infer O extends object ? O : never;

/**
 * Creates a client with a subset of the available resources to reduce bundle size.
 * Import the resource classes you need from the package's `resources/*` modules, and use the base
 * variants (`BaseCharacters`) when you do not need their sub-resources.
 *
 * @example
 * ```ts
 * import { BaseCharacters } from '<package>/resources/characters';
 * import { createClient } from '<package>/tree-shakable';
 *
 * const client = createClient({
 *   resources: [BaseCharacters],
 * });
 * ```
 */
export function createClient<const T extends ReadonlyArray<typeof APIResource>>(
  options: ClientOptions & { resources: T },
): PartialStainlexClient<InferClientStructure<T>> {
  const client = new BaseStainlexClient(options);
  for (const ResourceClass of options.resources) {
    const keyPath = ResourceClass._key;
    const name = keyPath[keyPath.length - 1];
    if (name === undefined) {
      throw new TypeError('A resource class needs a `_key` to be used with `createClient`.');
    }
    const resource = new (ResourceClass as unknown as ResourceConstructor)(client);
    let holder: object = client;
    for (const part of keyPath.slice(0, -1)) {
      holder = findOrCreateNamespace(holder, part);
    }
    attachResource(holder, name, resource, keyPath);
  }
  return client as unknown as PartialStainlexClient<InferClientStructure<T>>;
}

/** Reads the object `key` holds as a property of its own, or `undefined` when there is none. */
const readOwnObject = (target: object, key: string): object | undefined => {
  const value: unknown = Object.getOwnPropertyDescriptor(target, key)?.value;
  return typeof value === 'object' && value !== null ? value : undefined;
};

/** Sets `key` on `target` as an ordinary data property. */
const defineValue = (target: object, key: string, value: object): void => {
  Object.defineProperty(target, key, {
    value,
    configurable: true,
    enumerable: true,
    writable: true,
  });
};

/**
 * Finds the object a sub-resource's parents hang on, such as `client.teams` for `client.teams.logo`,
 * or makes it when no resource of that path was given.
 */
function findOrCreateNamespace(holder: object, part: string): object {
  const existing = readOwnObject(holder, part);
  if (existing !== undefined) {
    return existing;
  }
  const namespace = {};
  defineValue(holder, part, namespace);
  return namespace;
}

/**
 * Puts a resource at its key path. A namespace made earlier for the resource's sub-resources is
 * merged into it; a second resource with the same key is refused.
 */
function attachResource(
  holder: object,
  name: string,
  resource: APIResource,
  keyPath: readonly string[],
): void {
  const existing = readOwnObject(holder, name);
  if (existing === undefined) {
    defineValue(holder, name, resource);
    return;
  }
  if (existing instanceof APIResource) {
    throw new TypeError(`Resource at ${keyPath.join('.')} already exists!`);
  }
  Reflect.set(holder, name, Object.assign(resource, existing));
}

/**
 * `FromDeepEntry<['a', 'b', 'c'], 'value'>` -> `{ a: { b: { c: 'value'; }; }; }`
 */
type FromDeepEntry<K extends readonly PropertyKey[], V> =
  K['length'] extends 1 ? Record<K[0], V> & {}
  : K extends readonly [infer First extends PropertyKey, ...infer Rest extends readonly PropertyKey[]] ?
    Record<First, FromDeepEntry<Rest, V>>
  : never;

/**
 * `ResourcePath<{ _key: ["a", "b", "c"]; new (): Instance }>` -> `{ a: { b: { c: Instance; }; }; }`
 */
type ResourcePath<T extends typeof APIResource> =
  T extends typeof APIResource ? FromDeepEntry<T['_key'], InstanceType<T>> : never;

/**
 * `UnionToIntersection<{ a: 1 } | { b: 2 }>` -> `{ a: 1 } & { b: 2 }`
 */
type UnionToIntersection<U> =
  (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void ? I : never;

/**
 * Flattens the intersection of resource paths into one object type.
 */
type SimplifyResources<T> =
  T extends APIResource ? T
  : T extends object ? { [P in keyof T as string extends P ? never : P]: SimplifyResources<T[P]> }
  : T;
