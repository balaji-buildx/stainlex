/**
 * The named slots of the resource template, `runtime/src/core/resource.ts`: its own slot set, apart
 * from `ClientBaseSlot` (ruling 21-a). The block is kept when the SDK has tree shaking on and
 * removed otherwise (F21, M5c task 507). Filled by `ClientBaseTemplateService.fillResourceTemplate`.
 * Unconfirmed name.
 */
export enum ResourceSlot {
  /** Block: `APIResource`'s `static readonly _key`, with its doc comment, before `_client`. */
  resourceKey = 'resourceKey',
}
