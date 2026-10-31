import { isMap, isScalar, type Pair, type YAMLMap } from 'yaml';

import { Milestone } from '../enums/milestone.enum.js';
import type { IAdaptableOperation } from '../interfaces/i-adaptable-operation.js';
import type { IAdaptableParameter } from '../interfaces/i-adaptable-parameter.js';
import type { IAdaptationTarget } from '../interfaces/i-adaptation-target.js';
import type { IParameterSite } from '../interfaces/i-parameter-site.js';
import type { ISpecAdaptation } from '../interfaces/i-spec-adaptation.js';

/** The operation keys of a path item that the reference spec uses. */
const operationKeys = ['get', 'post', 'put', 'patch', 'delete'] as const;

/**
 * Lists every path item and operation that has its own parameters, path-item level first.
 *
 * @param target - the copies being adapted.
 * @returns each one with a label such as `get /v1/models`.
 */
function listParameterSites(target: IAdaptationTarget): IParameterSite[] {
  return Object.entries(target.spec.paths).flatMap(([path, pathItem]) => {
    const owners: Array<[string, IAdaptableOperation | undefined]> = [
      [path, pathItem],
      ...operationKeys.map((key): [string, IAdaptableOperation | undefined] => [
        `${key} ${path}`,
        pathItem[key],
      ]),
    ];
    return owners.flatMap(([label, owner]) =>
      owner?.parameters === undefined ? [] : [{ label, owner }],
    );
  });
}

/**
 * Says whether a lower bound excludes `0`, the value M0's generated tests give every number.
 *
 * @param parameter - the parameter whose schema is read.
 * @returns `true` when `0` is below the bound.
 */
function isZeroExcluded(parameter: IAdaptableParameter): boolean {
  const { minimum, exclusiveMinimum } = parameter.schema ?? {};
  const isMinimumAboveZero = minimum !== undefined && minimum > 0;
  const isExclusiveFromZero =
    (typeof exclusiveMinimum === 'number' && exclusiveMinimum >= 0) ||
    (exclusiveMinimum === true && minimum !== undefined && minimum >= 0);
  return isMinimumAboveZero || isExclusiveFromZero;
}

/**
 * Reads a config key as text.
 *
 * @param key - a YAML map key.
 * @returns its text.
 */
function toKeyName(key: unknown): string {
  return isScalar(key) ? String(key.value) : String(key);
}

/**
 * Moves one resource's nested resources to the top level of `resources`, as `<parent>_<child>`.
 *
 * @param resources - the config's `resources` map, which receives the hoisted resources.
 * @param pair - one resource's entry in it.
 * @returns one line per hoisted resource.
 */
function hoistSubresources(resources: YAMLMap, pair: Pair): string[] {
  const resource = pair.value;
  const subresources = isMap(resource) ? resource.get('subresources') : undefined;
  if (!isMap(resource) || !isMap(subresources)) {
    return [];
  }
  const parentName = toKeyName(pair.key);
  const changes = subresources.items.map((child) => {
    const childName = toKeyName(child.key);
    resources.set(`${parentName}_${childName}`, child.value);
    return `resources.${parentName}.subresources.${childName} -> resources.${parentName}_${childName}`;
  });
  resource.delete('subresources');
  return changes;
}

/**
 * Turns every nested resource of the config into a top-level resource named `<parent>_<child>`.
 *
 * @remarks
 * Nested resources are not honoured in M0 (`subresources` raises `Config/NotYetHonoured`). The M0
 * config builds `models` alone, which has none, so this changes nothing today. It stays registered
 * because the plan lists it, and it would act if the config widened before F6 lands.
 */
const flattenSubresources: ISpecAdaptation = {
  name: 'flattenSubresources',
  removedAt: Milestone.m1,
  removedBy: 'F6',
  apply(target: IAdaptationTarget): string[] {
    const resources = target.config.get('resources');
    if (!isMap(resources)) {
      return [];
    }
    const changes: string[] = [];
    // An array iterator also visits items appended while it runs, so a hoisted resource has its own
    // nested resources hoisted in turn, and deeper nesting needs no second pass.
    for (const pair of resources.items) {
      changes.push(...hoistSubresources(resources, pair));
    }
    return changes;
  },
};

/**
 * Removes every header parameter from the spec.
 *
 * @remarks
 * Every endpoint of the reference spec has header parameters (`anthropic-version`, `x-api-key`,
 * `anthropic-beta`), which the M0 TypeScript writer refuses ("params sent in header"). The header
 * parameters land with F10 and F11, and `anthropic-beta`'s `x-stainless-override-schema` with F8.
 * Prism for the wire comparison still serves the unadapted spec.
 */
const stripHeaderParameters: ISpecAdaptation = {
  name: 'stripHeaderParameters',
  removedAt: Milestone.m2,
  removedBy: 'F10, F11, F8',
  apply(target: IAdaptationTarget): string[] {
    return listParameterSites(target).flatMap(({ label, owner }) => {
      const parameters = owner.parameters ?? [];
      owner.parameters = parameters.filter((parameter) => parameter.in !== 'header');
      return parameters
        .filter((parameter) => parameter.in === 'header')
        .map((parameter) => `${label}: header ${parameter.name}`);
    });
  },
};

/**
 * Removes a parameter's lower bound when it excludes `0`.
 *
 * @remarks
 * M0's generated tests take values from types alone (F35's M0 status), so every number is `0`.
 * `models.list` has `limit` with `minimum: 1`, so the build's own test step gets 422 from Prism and the
 * build exits 1, keeping no output. This is a workaround added by the parity gate's implementer, not
 * one the approved plan lists. Its name is to be confirmed, and so is its removal milestone: F35 says
 * examples, enums and formats reach test values in M2 and names no milestone for bounds
 * (UNCONFIRMED). It cannot change
 * what is compared: the SDK model carries no bounds, so the generated `src/` is the same with or without
 * it, and only the build's bundled mock spec differs. Prism for the wire comparison serves the
 * unadapted spec.
 */
const dropBoundsExcludingZero: ISpecAdaptation = {
  name: 'dropBoundsExcludingZero',
  removedAt: Milestone.m2,
  removedBy: 'F35',
  apply(target: IAdaptationTarget): string[] {
    return listParameterSites(target).flatMap(({ label, owner }) =>
      (owner.parameters ?? []).filter(isZeroExcluded).map((parameter) => {
        delete parameter.schema?.minimum;
        delete parameter.schema?.exclusiveMinimum;
        return `${label}: lower bound of ${parameter.in} parameter ${parameter.name}`;
      }),
    );
  },
};

/**
 * Every adaptation, in the order it is applied (parity gate plan §4).
 *
 * @remarks
 * `addInfoVersion` is not here: since D28 a spec without `info.version` is a Warning, so it builds.
 */
export const adaptations: readonly ISpecAdaptation[] = [
  flattenSubresources,
  stripHeaderParameters,
  dropBoundsExcludingZero,
];
