/**
 * The discriminator a discriminated union's chosen variant must carry (`PythonTestValueService`):
 * the property the union is discriminated by and the value that names the variant.
 */
export interface IPythonDiscriminatorValue {
  /** The discriminator property's wire name. */
  property: string;
  /** The variant's discriminator value (`IUnionVariantModel.discriminatorValue`). */
  value: string;
}
