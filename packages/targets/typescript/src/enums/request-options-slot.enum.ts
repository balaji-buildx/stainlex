/**
 * The named slots of the request options template, `runtime/src/internal/request-options.ts`: its
 * own slot set, apart from `ClientBaseSlot` (ruling 21-a). Both are block slots around what
 * `__security` needs, kept when the SDK sends the option and removed otherwise (F21 note, M5c task
 * 495). Filled by `ClientBaseTemplateService.fillRequestOptions`. Unconfirmed name.
 */
export enum RequestOptionsSlot {
  /** Block: `type SecurityRequirement`, with its doc comment, before `FinalRequestOptions`. */
  securityRequirementType = 'securityRequirementType',
  /** Block: `RequestOptions#__security`, with its doc comment, at the end of the type. */
  securityOption = 'securityOption',
}
