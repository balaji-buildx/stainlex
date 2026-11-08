import {
  type IMethodModel,
  isHeaderSentByMethod,
  ParameterLocation,
  PrimitiveKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import type { MethodShapeFactory } from '../interfaces/i-method-shape-factory.js';
import type { IComposedTypeSource } from '../interfaces/i-composed-type-source.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';
import type { ComposedTypeService } from './composed-type.service.js';

/**
 * Lists the path parameters of a method that no URL segment can carry, and the header parameters
 * `toString()` cannot send, for `MethodShapeService` (F19): both are one text value.
 */
export class PathParameterShapeService {
  /**
   * @param composedTypeService - decides what an `allOf` composition is, so a path parameter that
   *   composes scalars is a scalar and not an object.
   */
  constructor(private readonly composedTypeService: ComposedTypeService) {}

  /**
   * Lists the path parameters that are a list or an object: a URL segment is one scalar, and no
   * Stainless source says how a list or an object is serialised into one, so the writer refuses it
   * rather than invent a serialisation (F19). A path parameter the SDK fills in is a constant.
   */
  listPathTypeShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    return method.parameters
      .filter(({ location }) => location === ParameterLocation.path)
      .flatMap(({ wireName, type, specPointer }) => {
        const nonScalar = this.describeNonScalarType(type, scope, new Set());
        return nonScalar === null
          ? []
          : [
              shape(
                UnwritableShapeKind.pathParameterType,
                `path parameter ${wireName} is ${nonScalar}, which no URL segment carries without a serialisation Stainless does not document`,
                specPointer,
              ),
            ];
      });
  }

  /**
   * Lists the header parameters `toString()` cannot send: one with no type (`unknown` has no
   * `toString()` to call, so the method would not compile) and one that holds an object, which it
   * would send as `[object Object]`: an object, a list of objects, a union with such a variant, or
   * a model that is one (P1, F19). A list of scalars is comma-joined. A header the client sends on
   * every request is not the method's to send, so it is not listed (OD-59).
   */
  listHeaderTypeShapes(
    method: IMethodModel,
    shape: MethodShapeFactory,
    scope: ITypeScope,
  ): IUnwritableShape[] {
    return method.parameters
      .filter(isHeaderSentByMethod)
      .flatMap(({ wireName, type, specPointer }) => {
        const unsendable = this.describeUnsendableHeaderType(type, scope);
        return unsendable === null
          ? []
          : [
              shape(
                UnwritableShapeKind.headerParameterType,
                `header parameter ${wireName} ${unsendable}`,
                specPointer,
              ),
            ];
      });
  }

  /**
   * Says why a header parameter's type cannot be sent through `toString()`.
   *
   * @param type - the type.
   * @param scope - where the type is written, and every declared model by name.
   * @returns the reason, or `null` for a type `toString()` sends as text.
   */
  private describeUnsendableHeaderType(type: TypeReference, scope: ITypeScope): string | null {
    if (type.kind === TypeReferenceKind.primitive && type.primitive === PrimitiveKind.unknown) {
      return 'has no type, which toString() cannot send';
    }
    if (type.kind === TypeReferenceKind.array) {
      return this.describeUnsendableHeaderType(type.items, scope);
    }
    if (type.kind === TypeReferenceKind.union) {
      return (
        type.variants
          .map((variant) => this.describeUnsendableHeaderType(variant.type, scope))
          .find((described) => described !== null) ?? null
      );
    }
    const nonScalar = this.describeNonScalarType(type, scope, new Set());
    return nonScalar === null || nonScalar === 'a list'
      ? null
      : 'is an object, which toString() would send as [object Object]';
  }

  /**
   * Says whether a type is a list or an object, following a reference to a declared model and its
   * aliases to what it is. A composition (`allOf`) is read through
   * `ComposedTypeService.resolveScalarComposition`, never a second copy of its rule.
   *
   * @param type - the type.
   * @param scope - where the type is written, and every declared model by name.
   * @param visited - the models already followed, which ends an alias cycle.
   * @returns `a list`, `an object`, a composition no one value satisfies, or `null` for a scalar,
   *   an enum, a model that is not found and anything else a URL segment can hold.
   */
  private describeNonScalarType(
    type: TypeReference,
    scope: ITypeScope,
    visited: Set<string>,
  ): string | null {
    if (type.kind === TypeReferenceKind.array) {
      return 'a list';
    }
    if (type.kind === TypeReferenceKind.object) {
      return this.describeComposition(type, scope);
    }
    if (type.kind === TypeReferenceKind.union) {
      return (
        type.variants
          .map((variant) => this.describeNonScalarType(variant.type, scope, new Set(visited)))
          .find((described) => described !== null) ?? null
      );
    }
    return type.kind === TypeReferenceKind.model
      ? this.describeNonScalarModel(type.name, scope, visited)
      : null;
  }

  /**
   * Says whether a declared model is a list or an object, following its alias to its target.
   *
   * @param name - the model's name.
   * @param scope - where the model is written, and every declared model by name.
   * @param visited - the models already followed, which ends an alias cycle.
   * @returns what `describeNonScalarType` returns for the model.
   */
  private describeNonScalarModel(
    name: string,
    scope: ITypeScope,
    visited: Set<string>,
  ): string | null {
    const definition = scope.definitions.get(name);
    if (definition === undefined || visited.has(name)) {
      return null;
    }
    visited.add(name);
    if (definition.aliasOf !== null) {
      return this.describeNonScalarModel(definition.aliasOf, scope, visited);
    }
    return definition.nonObjectType === null
      ? this.describeComposition(definition, scope)
      : this.describeNonScalarType(definition.nonObjectType, scope, visited);
  }

  /**
   * Says what an object-typed path parameter is once its composition is read: an object when every
   * part is object-shaped, a list when the parts compose lists, a scalar when they compose scalars.
   *
   * @param source - the object type or the declared model.
   * @param scope - where the type is written.
   * @returns `an object`, `a list`, a composition no one value satisfies, or `null` for a scalar.
   */
  private describeComposition(source: IComposedTypeSource, scope: ITypeScope): string | null {
    const composition = this.composedTypeService.resolveScalarComposition(source, scope);
    if (composition === null) {
      return 'an object';
    }
    if (composition.valueType === null) {
      return `a composition no one value satisfies (${composition.refusal})`;
    }
    return composition.valueType.kind === TypeReferenceKind.array ? 'a list' : null;
  }
}
