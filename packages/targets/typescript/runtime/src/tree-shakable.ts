import { BaseStainlexClient, type ClientOptions } from './client';
import { APIResource } from './core/resource';
import { hasOwn } from './internal/utils/values';

export type PartialStainlexClient<T extends object> = BaseStainlexClient & T;

type InferClientStructure<T extends ReadonlyArray<typeof APIResource>> =
  SimplifyResources<UnionToIntersection<ResourcePath<T[number]>>> extends infer O extends object ? O : never;

/**
 * Creates a client with a subset of the available resources to reduce
 * bundle size.
 * Import the resource classes you need from the package's `resources/*` modules.
 * Use the BaseResource variants if you do not need to use subresources.
 */
export function createClient<const T extends ReadonlyArray<typeof APIResource>>(
  options: ClientOptions & { resources: T },
): PartialStainlexClient<InferClientStructure<T>> {
  const client = new BaseStainlexClient(options);
  for (const ResourceClass of options.resources) {
    const resourceInstance: APIResource = new (
      ResourceClass as unknown as new (client: BaseStainlexClient) => APIResource
    )(client);
    let object: object = client;
    for (const part of ResourceClass._key.slice(0, -1)) {
      if (hasOwn(object, part)) {
        object = object[part];
      } else {
        Object.defineProperty(object, part, {
          value: (object = {}),
          configurable: true,
          enumerable: true,
          writable: true,
        });
      }
    }
    const [name = ''] = ResourceClass._key.slice(-1);
    if (!hasOwn(object, name)) {
      Object.defineProperty(object, name, {
        value: resourceInstance,
        configurable: true,
        enumerable: true,
        writable: true,
      });
    } else {
      const existing: unknown = Reflect.get(object, name);
      if (existing instanceof APIResource) {
        throw new TypeError(`Resource at ${ResourceClass._key.join('.')} already exists!`);
      } else {
        Reflect.set(object, name, Object.assign(resourceInstance, existing as object));
      }
    }
  }
  return client as unknown as PartialStainlexClient<InferClientStructure<T>>;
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
