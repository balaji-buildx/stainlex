import type { IObjectTypeReference } from '@stainlex/sdk-model';

/**
 * An inline object a v2 JSON params field holds, plainly, as a list's items or as a map's values,
 * which v2 writes as a params struct of its own (`ParamInlineObjectService.findInlineObject`,
 * task 639).
 */
export interface IGoParamsInlineObject {
  /**
   * The struct's Go type name, which its own inline types are named under: `InstanceNewParamsGPU`,
   * or for a list item or a map value the singular, `InstanceNewParamsCredential`.
   */
  name: string;
  /** The inline object. */
  type: IObjectTypeReference;
  /** What the field's Go type puts before the struct's name: `''`, `[]` or `map[string]`. */
  typePrefix: string;
}
