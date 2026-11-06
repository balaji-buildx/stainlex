import {
  type IModelDefinition,
  type IModelTypeReference,
  type IObjectTypeReference,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';

import { reservedTypeNames } from '../constants/reserved-type-names.constant.js';
import { TypePosition } from '../enums/type-position.enum.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';

/**
 * Decides which declared model a reference names in a position (F7, F21): a model with a
 * `param_model` is written as that params model where a caller sends it, and unchanged where the
 * API returns it.
 *
 * @remarks
 * TypeScript's structural types need no conversion helper to pass a value from one to the other, so
 * none is written. UNCONFIRMED (D38): the config reference describes `param_model` as generating
 * conversion helpers, but no TypeScript SDK that uses it was found (erratum 29-R1, inactive).
 *
 * The swap happens once, at the reference a request position names. A declared model is written as
 * its spec authors it, so a params model's own fields name the models its schema names, whatever
 * their params models are. UNCONFIRMED (D38): whether a params model's fields map their models too.
 *
 * The one thing it keeps is a memo of the scopes it built, keyed by the SDK model's models array, so
 * each scope is built once per SDK model however many methods and files ask for it. The scope is a
 * pure function of the models, so the memo never changes an output.
 *
 * A property whose type is a `$ref` carries the referenced model's description (the SDK model's
 * rule), so a swapped reference is documented with the original model's description. UNCONFIRMED
 * (D38): whether Stainless documents it with the params model's description.
 */
export class TypePositionService {
  private readonly builtScopes = new WeakMap<
    readonly IModelDefinition[],
    Map<TypePosition, ITypeScope>
  >();

  /**
   * Builds the scope a type is written in, once per SDK model and position.
   *
   * @param position - where the type is written.
   * @param models - every declared model of the SDK model.
   * @returns the scope.
   */
  buildScope(position: TypePosition, models: readonly IModelDefinition[]): ITypeScope {
    const scopes = this.builtScopes.get(models) ?? new Map<TypePosition, ITypeScope>();
    this.builtScopes.set(models, scopes);
    const built = scopes.get(position) ?? {
      position,
      isSharedType: false,
      definitions: new Map(models.map((definition) => [definition.name, definition])),
      shadowedGlobalNames: new Set(
        reservedTypeNames.filter((name) => models.some((model) => model.name === name)),
      ),
    };
    scopes.set(position, built);
    return built;
  }

  /**
   * Builds the scope a declared model or a shared type is written in: the response scope, marked as
   * one type for both sides of the wire (unconfirmed name).
   *
   * @remarks
   * A fresh object per call, not memoised like `buildScope`'s: it is built once per file, and its
   * `definitions` map is the memoised scope's, so nothing is rebuilt.
   *
   * @param models - every declared model of the SDK model.
   * @returns the scope.
   */
  buildSharedTypeScope(models: readonly IModelDefinition[]): ITypeScope {
    return { ...this.buildScope(TypePosition.response, models), isSharedType: true };
  }

  /**
   * Names a reserved global type as the writer writes it: `Record`, or `globalThis.Record` when a
   * declared model of that name would hide the built-in. Every file is written in the same scope, so
   * a file that declares such a model, and a file that imports it, both name the built-in
   * `globalThis.Record`; the form compiles under TypeScript 5 `strict` (D46, ruling R11).
   *
   * @param name - the global's name, one of the writer's reserved type names.
   * @param scope - where the type is written.
   * @returns the name to write.
   */
  qualifyGlobalName(name: string, scope: ITypeScope): string {
    return scope.shadowedGlobalNames.has(name) ? `globalThis.${name}` : name;
  }

  /**
   * Moves a scope to another position, keeping its models.
   *
   * @param scope - the scope.
   * @param position - the new position.
   * @returns the scope at that position.
   */
  changePosition(scope: ITypeScope, position: TypePosition): ITypeScope {
    return { ...scope, position };
  }

  /**
   * Names the model a reference writes: its params model in a request position when it has one,
   * else its own name.
   *
   * @param name - the referenced model's name.
   * @param scope - where the reference is written.
   * @returns the name to write.
   */
  resolveModelName(name: string, scope: ITypeScope): string {
    return scope.position === TypePosition.request
      ? (scope.definitions.get(name)?.paramsModelName ?? name)
      : name;
  }

  /**
   * Names the models a composition writes: each composed model, or its params model in a request
   * position.
   *
   * @param composedModels - the composed models, in `allOf` order.
   * @param scope - where the composition is written.
   * @returns the references to write, in the same order.
   */
  resolveComposedModels(
    composedModels: readonly IModelTypeReference[],
    scope: ITypeScope,
  ): IModelTypeReference[] {
    return composedModels.map((reference) => ({
      ...reference,
      name: this.resolveModelName(reference.name, scope),
    }));
  }

  /**
   * Lists the declared models a type reference uses as written in a position, so the file using it
   * can import them.
   *
   * @param reference - the type to search.
   * @param scope - where the type is written.
   * @returns the model names, in the order they appear, possibly repeated.
   */
  listModelNames(reference: TypeReference, scope: ITypeScope): string[] {
    switch (reference.kind) {
      case TypeReferenceKind.primitive:
        return [];
      case TypeReferenceKind.model:
        return [this.resolveModelName(reference.name, scope)];
      case TypeReferenceKind.array:
        return this.listModelNames(reference.items, scope);
      case TypeReferenceKind.object:
        return this.listObjectModelNames(reference, scope);
      case TypeReferenceKind.union:
        return reference.variants.flatMap((variant) => this.listModelNames(variant.type, scope));
      case TypeReferenceKind.enum:
      case TypeReferenceKind.constant:
        return [];
    }
  }

  /**
   * Lists the models the properties of an object's composed models use, when the object has extra
   * properties: its index signature is widened over them, so the file writing it names them.
   *
   * @param source - the object, or the model.
   * @param scope - where the object is written; the composed models' properties are written as
   *   their spec authors them.
   * @returns the model names, possibly repeated; none when the object has no extra properties.
   */
  listInheritedPropertyModelNames(
    source: Pick<IComposedTypeSource, 'additionalProperties' | 'composedModels'>,
    scope: ITypeScope,
  ): string[] {
    if (source.additionalProperties === null) {
      return [];
    }
    const composedNames = this.resolveComposedModels(source.composedModels, scope).map(
      ({ name }) => name,
    );
    return this.listModelPropertyNames(
      composedNames,
      this.changePosition(scope, TypePosition.response),
      new Set(),
    );
  }

  /**
   * Lists the models the properties of some declared models use, through the models they alias or
   * compose; a model met twice, or on a cycle, counts once.
   */
  private listModelPropertyNames(
    names: readonly string[],
    modelScope: ITypeScope,
    visited: Set<string>,
  ): string[] {
    return names.flatMap((name) => {
      const definition = modelScope.definitions.get(name);
      if (definition === undefined || visited.has(name)) {
        return [];
      }
      visited.add(name);
      if (definition.aliasOf !== null) {
        return this.listModelPropertyNames([definition.aliasOf], modelScope, visited);
      }
      return [
        ...this.listModelPropertyNames(
          definition.composedModels.map((composed) => composed.name),
          modelScope,
          visited,
        ),
        ...definition.properties.flatMap((property) =>
          this.listModelNames(property.type, modelScope),
        ),
      ];
    });
  }

  /**
   * Lists the declared models an inline object uses: those it composes, those its unmerged parts
   * use, then its properties' and its extra properties'.
   */
  private listObjectModelNames(reference: IObjectTypeReference, scope: ITypeScope): string[] {
    return [
      ...this.resolveComposedModels(reference.composedModels, scope).map(({ name }) => name),
      ...this.listInheritedPropertyModelNames(reference, scope),
      ...reference.unmergedTypes.flatMap((type) => this.listModelNames(type, scope)),
      ...reference.properties.flatMap((property) => this.listModelNames(property.type, scope)),
      ...(reference.additionalProperties === null
        ? []
        : this.listModelNames(reference.additionalProperties, scope)),
    ];
  }
}
