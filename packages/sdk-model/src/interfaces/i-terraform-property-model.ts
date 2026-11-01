/**
 * What a property's Terraform extensions say about its attribute (F8, F29).
 *
 * @remarks
 * Carried at model level only (D31): no target writer acts on it until the Terraform target exists.
 */
export interface ITerraformPropertyModel {
  /**
   * From `x-stainless-terraform-configurability`: `required`, `optional`, `computed` or
   * `computed_optional`, or `null` for the configurability Terraform infers.
   */
  configurability: string | null;
  /** From `x-stainless-collection-type` on an array property: `list` or `set`, or `null` for `list`. */
  collectionType: string | null;
  /** From `x-stainless-terraform-always-send`: the attribute is always sent on update. */
  isAlwaysSent: boolean;
}
