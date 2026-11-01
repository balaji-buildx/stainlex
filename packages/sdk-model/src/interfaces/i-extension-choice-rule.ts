/**
 * What an extension whose value is one of a fixed list takes, and the code raised for any other
 * value (F8).
 */
export interface IExtensionChoiceRule {
  /** The values it takes, for example `list` and `set`. */
  choices: readonly string[];
  /** The diagnostic code of any other value, for example `Terraform/XStainlessCollectionInvalid`. */
  code: string;
}
