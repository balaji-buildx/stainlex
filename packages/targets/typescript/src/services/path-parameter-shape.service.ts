import {
  type IMethodModel,
  type IModelDefinition,
  ParameterLocation,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { type IUnwritableShape, UnwritableShapeKind } from '@stainlex/writer-kit';

import type { MethodShapeFactory } from '../interfaces/i-method-shape-factory.js';
import type { ITypeScope } from '../interfaces/i-type-scope.js';

/**
 * Lists the path parameters of a method that no URL segment can carry, for `MethodShapeService`
 * (F19).
 */
export class PathParameterShapeService {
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
        const nonScalar = this.describeNonScalarType(type, scope.definitions, new Set());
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
   * Says whether a type is a list or an object, following a reference to a declared model and its
   * aliases to what it is.
   *
   * @param type - the type.
   * @param definitions - every declared model, by name.
   * @param visited - the models already followed, which ends an alias cycle.
   * @returns `a list`, `an object`, or `null` for a scalar, an enum, a model that is not found and
   *   anything else a URL segment can hold.
   */
  private describeNonScalarType(
    type: TypeReference,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visited: Set<string>,
  ): string | null {
    if (type.kind === TypeReferenceKind.array) {
      return 'a list';
    }
    if (type.kind === TypeReferenceKind.object) {
      return 'an object';
    }
    if (type.kind === TypeReferenceKind.union) {
      return (
        type.variants
          .map((variant) => this.describeNonScalarType(variant.type, definitions, new Set(visited)))
          .find((described) => described !== null) ?? null
      );
    }
    return type.kind === TypeReferenceKind.model
      ? this.describeNonScalarModel(type.name, definitions, visited)
      : null;
  }

  /**
   * Says whether a declared model is a list or an object, following its alias to its target.
   *
   * @param name - the model's name.
   * @param definitions - every declared model, by name.
   * @param visited - the models already followed, which ends an alias cycle.
   * @returns `a list`, `an object`, or `null` for a scalar, an enum or a model that is not found.
   */
  private describeNonScalarModel(
    name: string,
    definitions: ReadonlyMap<string, IModelDefinition>,
    visited: Set<string>,
  ): string | null {
    const definition = definitions.get(name);
    if (definition === undefined || visited.has(name)) {
      return null;
    }
    visited.add(name);
    if (definition.aliasOf !== null) {
      return this.describeNonScalarModel(definition.aliasOf, definitions, visited);
    }
    return definition.nonObjectType === null
      ? 'an object'
      : this.describeNonScalarType(definition.nonObjectType, definitions, visited);
  }
}
