/**
 * The discriminator a union's test value sets on the variant it fills, so the value is the variant
 * the union selects it by (F35).
 */
export interface IDiscriminatorSetting {
  /** The union's `discriminator.propertyName`, which the variant's object holds. */
  propertyName: string;
  /** The variant's discriminator value, the text its property is set to. */
  value: string;
}
