import { Milestone } from '../enums/milestone.enum.js';
import type { IAdaptableOperation } from '../interfaces/i-adaptable-operation.js';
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
 * Every adaptation, in the order it is applied (parity gate plan §4).
 *
 * @remarks
 * `addInfoVersion` is not here: since D28 a spec without `info.version` is a Warning, so it builds.
 */
export const adaptations: readonly ISpecAdaptation[] = [stripHeaderParameters];
