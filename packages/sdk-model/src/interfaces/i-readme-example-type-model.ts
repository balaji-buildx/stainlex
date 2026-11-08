import type { ReadmeExampleTypeForm } from '@stainlex/config';

/**
 * One `readme.example_types` entry: the model that illustrates a kind of type in the README (F34).
 *
 * @remarks
 * Carried as written. Whether the dotted `model` names a model of the SDK is not checked here
 * (UNCONFIRMED: Stainless's check is undocumented).
 */
export interface IReadmeExampleTypeModel {
  /** Which kind of type the entry illustrates. */
  kind: ReadmeExampleTypeForm;
  /** The dotted path of the model, such as `cards.card`, or `null` when the entry names none. */
  model: string | null;
  /** The property to show, or `null` (every form but `enum`). */
  property: string | null;
  /** The enum member to show, or `null` (`enum` only). */
  option: string | null;
}
