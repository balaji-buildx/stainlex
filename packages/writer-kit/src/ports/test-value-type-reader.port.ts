import type { IModelDefinition, IModelTypeReference, IPropertyModel } from '@stainlex/sdk-model';

import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { IScalarComposition } from '../interfaces/i-scalar-composition.js';

/**
 * What the test-value deriver needs to know of how one target writes its types, at one type
 * position: which model a reference names, which fields a model's declaration writes, and what a
 * composition of scalars is (F35, task 473).
 *
 * @remarks
 * The deriver's rules (bounds, lengths, `pattern`, formats, items, examples, `oneOf` exclusivity,
 * D4 omission and the operation skips) are the same for every target, so they live in writer-kit.
 * Where a target writes a model under another name (TypeScript's params model or Param form), or
 * leaves a field out of one side of the wire, the deriver asks the reader. A reader is bound to one
 * position; `resolveFieldReader` gives the reader for a model's own fields. Each method answers as
 * the target's own type writer does, so a test value never sends a field the SDK's type lacks.
 */
export interface ITestValueTypeReader {
  /**
   * Names the model a reference writes at this position.
   *
   * @param name - the referenced model's name in the SDK model.
   * @returns the name the target writes, which also identifies the model while it is being filled.
   */
  resolveModelName(name: string): string;
  /**
   * Finds the declared model a written name names.
   *
   * @param name - a name `resolveModelName` returned.
   * @returns the definition, or `undefined` for a name no model is declared under.
   */
  findDefinition(name: string): IModelDefinition | undefined;
  /**
   * Gives the reader of a model's own fields, at the position its declaration writes them in.
   *
   * @param name - the referenced model's name, before `resolveModelName`.
   * @returns the reader of the model's fields.
   */
  resolveFieldReader(name: string): ITestValueTypeReader;
  /**
   * Whether a property is written at this position.
   *
   * @param property - the property.
   * @returns `true` when the target's type holds the property here.
   */
  isPropertyWritten(property: IPropertyModel): boolean;
  /**
   * Names the models a composition writes at this position.
   *
   * @param composedModels - the composed models, in `allOf` order.
   * @returns the references to read, in the same order.
   */
  resolveComposedModels(composedModels: readonly IModelTypeReference[]): IModelTypeReference[];
  /**
   * Decides what a composition with a scalar part, of lists, or with a non-object part is.
   *
   * @param source - the composed type.
   * @returns the outcome, or `null` when every part is object-shaped, so the composition is an
   *   object as usual.
   */
  resolveScalarComposition(source: IComposedTypeSource): IScalarComposition | null;
}
