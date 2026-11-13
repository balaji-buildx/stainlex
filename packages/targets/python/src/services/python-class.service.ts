import type { IObjectTypeReference, IPropertyModel } from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { isWritablePythonName } from '../constants/python-identifier.constant.js';
import { pythonImports } from '../constants/python-imports.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IPythonAnnotation } from '../interfaces/i-python-annotation.js';
import type { IPythonCodeBlock } from '../interfaces/i-python-code-block.js';
import type { IPythonField } from '../interfaces/i-python-field.js';
import type { IPythonNestedClasses } from '../interfaces/i-python-nested-classes.js';
import type { IPythonTypeScope } from '../interfaces/i-python-type-scope.js';
import type { PythonAnnotationService } from './python-annotation.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/**
 * Writes a class of the `types/` package: a Pydantic model's or a `TypedDict`'s fields, and the
 * classes of the inline objects it holds.
 *
 * @remarks
 * The field forms are the observed ones (`wiki/03-stainless-reference/python-output-observed-v1.md`,
 * topic 5):
 * - a model field is `name: T` when required and `name: Optional[T] = None` when not, or when it is
 *   nullable (`A types/message.py:24,78@40155da`, a required nullable field); a wire name
 *   Python casing changes is kept as `FieldInfo(alias="wireName")`, with `default=None` when
 *   optional (`O types/vehicles_for_agency_list_response.py:51@b90fe1f`,
 *   `O types/agency_retrieve_response.py:27@b90fe1f`);
 * - a params field is `name: Required[T]` when required and `name: T` when not, in a
 *   `TypedDict(total=False)`; a renamed one is `Annotated[T, PropertyInfo(alias="wireName")]`
 *   inside the `Required` (`O types/arrival_and_departure_retrieve_params.py:13-21@b90fe1f`);
 * - fields are separated by a blank line, where the observed output puts each field's docstring.
 *   Docstrings are not written yet (`Unsupported/BehaviourNotWritten`).
 * - Required fields come first, then the others (`O types/agency_retrieve_response.py:15-33@b90fe1f`
 *   against its spec's alphabetical `Agency`; `A types/completion_create_params.py:26-101@40155da`).
 *   Within each group the spec order is kept, as I's hash-verified spec shows
 *   (`I types/reranking_create_params.py:13-60@12b6674`); A and O look alphabetical, with `id`
 *   first in A, against specs that cannot be tied to their SHAs. Which is Stainless's rule is
 *   UNCONFIRMED.
 * - A class with no fields is `pass` (UNCONFIRMED: no observed class is empty).
 * - A model's write-only property is optional, as one type serves both sides (D79); a params class
 *   leaves out read-only properties (F19).
 */
export class PythonClassService {
  /**
   * @param pythonAnnotationService - writes each field's annotation and lists inline objects.
   * @param pythonNamingService - names fields and inline objects.
   */
  constructor(
    private readonly pythonAnnotationService: PythonAnnotationService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Writes one class.
   *
   * @param name - the class name.
   * @param base - what the class extends, such as `BaseModel` (see `toDefaultBase`).
   * @param fields - its fields, in source order.
   * @param scope - the side the class is written for.
   * @returns the class and its imports.
   */
  renderClass(
    name: string,
    base: IPythonAnnotation,
    fields: readonly IPythonField[],
    scope: IPythonTypeScope,
  ): IPythonCodeBlock {
    const ordered = [
      ...fields.filter(({ isRequired }) => isRequired),
      ...fields.filter(({ isRequired }) => !isRequired),
    ];
    const renderedFields = ordered.map((field) => this.renderField(field, scope));
    return {
      lines: [
        `class ${name}(${base.text}):`,
        ...(renderedFields.length === 0
          ? ['    pass']
          : renderedFields.flatMap(({ text }, index) => [
              ...(index === 0 ? [] : ['']),
              `    ${text}`,
            ])),
      ],
      imports: [...base.imports, ...renderedFields.flatMap(({ imports }) => imports)],
    };
  }

  /**
   * Writes the classes of the inline objects a set of fields holds.
   *
   * @param fields - the fields.
   * @param scope - the side the classes are written for.
   * @returns the classes, after the objects they hold in a model and before them in a params type
   *   (`PythonAnnotationService.listNestedObjects`), with their `__all__` names in declaration-tree
   *   order.
   */
  renderNestedClasses(
    fields: readonly IPythonField[],
    scope: IPythonTypeScope,
  ): IPythonNestedClasses {
    const isModelSide = scope.side === PythonTypeSide.model;
    const toObjects = (isChildrenFirst: boolean): IObjectTypeReference[] =>
      fields.flatMap((field) =>
        this.pythonAnnotationService.listNestedObjects(field.type, isChildrenFirst),
      );
    const blocks = toObjects(isModelSide).map((object) =>
      this.renderClass(
        this.requireNestedName(object),
        this.toDefaultBase(scope),
        this.toFields(object.properties, scope.side),
        scope,
      ),
    );
    return { blocks, names: toObjects(false).map((object) => this.requireNestedName(object)) };
  }

  /**
   * Names what a class with no base of its own extends: `BaseModel` for a model
   * (`O types/agency_retrieve_response.py:14@b90fe1f`), `TypedDict, total=False` for a params type
   * (`O types/arrival_and_departure_retrieve_params.py:12@b90fe1f`).
   *
   * @param scope - the side.
   * @returns the base and its import.
   */
  toDefaultBase(scope: IPythonTypeScope): IPythonAnnotation {
    return scope.side === PythonTypeSide.model
      ? { text: 'BaseModel', imports: [pythonImports.baseModel] }
      : { text: 'TypedDict, total=False', imports: [pythonImports.typedDict] };
  }

  /**
   * Reads properties as fields of one side: those not excluded from Python, a params type leaving
   * out the read-only ones, a model writing the write-only ones optional.
   *
   * @param properties - a model's or an inline object's properties.
   * @param side - the side.
   * @returns the fields, in property order.
   */
  toFields(properties: readonly IPropertyModel[], side: PythonTypeSide): IPythonField[] {
    const isModelSide = side === PythonTypeSide.model;
    return properties
      .filter(({ excludedTargets }) => !excludedTargets.includes(pythonTarget))
      .filter(({ isReadOnly }) => isModelSide || !isReadOnly)
      .map((property) => ({
        name: property.wireName,
        wireName: property.wireName,
        type: property.type,
        isRequired: property.isRequired && !(isModelSide && property.isWriteOnly),
      }));
  }

  /**
   * Writes one field of a class, by side.
   *
   * @param field - the field.
   * @param scope - the side the class is written for.
   * @returns the field's line and its imports.
   * @throws UnwritableSdkModelException for a name Python casing does not make an identifier, or a
   *   type the writer does not write yet.
   */
  renderField(field: IPythonField, scope: IPythonTypeScope): IPythonAnnotation {
    const name = this.pythonNamingService.toMemberName(field.name);
    if (!isWritablePythonName(name)) {
      throw new UnwritableSdkModelException(
        pythonTarget,
        scope.subject,
        `field ${field.wireName}: a name Python casing does not make an identifier`,
      );
    }
    const alias = name === field.wireName ? null : field.wireName;
    return scope.side === PythonTypeSide.model
      ? this.renderModelField(name, alias, field, scope)
      : this.renderParamsField(name, alias, field, scope);
  }

  /**
   * A model field: `name: T` when required and not nullable, else `name: Optional[T] = None`, a
   * nullable field defaulting to `None` even when required (`A types/message.py:24,78@40155da`,
   * `I types/ilgs/v1/segment.py:137@12b6674`); aliased through `FieldInfo`.
   */
  private renderModelField(
    name: string,
    alias: string | null,
    field: IPythonField,
    scope: IPythonTypeScope,
  ): IPythonAnnotation {
    const annotation = this.pythonAnnotationService.toAnnotation(field.type, scope);
    const aliasText = alias === null ? null : `alias=${JSON.stringify(alias)}`;
    const aliasImports = alias === null ? [] : [pythonImports.fieldInfo];
    if (field.isRequired && !field.type.isNullable) {
      const value = aliasText === null ? '' : ` = FieldInfo(${aliasText})`;
      return {
        text: `${name}: ${annotation.text}${value}`,
        imports: [...annotation.imports, ...aliasImports],
      };
    }
    const optional = field.type.isNullable
      ? annotation
      : {
          text: `Optional[${annotation.text}]`,
          imports: [pythonImports.optional, ...annotation.imports],
        };
    const value = aliasText === null ? 'None' : `FieldInfo(${aliasText}, default=None)`;
    return {
      text: `${name}: ${optional.text} = ${value}`,
      imports: [...optional.imports, ...aliasImports],
    };
  }

  /** A params field: `name: T`, or `name: Required[T]`, aliased through `PropertyInfo`. */
  private renderParamsField(
    name: string,
    alias: string | null,
    field: IPythonField,
    scope: IPythonTypeScope,
  ): IPythonAnnotation {
    const annotation = this.pythonAnnotationService.toAnnotation(field.type, scope);
    let typed = annotation;
    if (alias !== null) {
      if (annotation.text.startsWith('Annotated[')) {
        throw new UnwritableSdkModelException(
          pythonTarget,
          scope.subject,
          `param ${field.wireName}: an alias on a formatted value`,
        );
      }
      typed = {
        text: `Annotated[${annotation.text}, PropertyInfo(alias=${JSON.stringify(alias)})]`,
        imports: [pythonImports.annotated, pythonImports.propertyInfo, ...annotation.imports],
      };
    }
    return field.isRequired
      ? {
          text: `${name}: Required[${typed.text}]`,
          imports: [pythonImports.required, ...typed.imports],
        }
      : { text: `${name}: ${typed.text}`, imports: typed.imports };
  }

  /** The class name of an inline object `listNestedObjects` returned, which always has one. */
  private requireNestedName(object: IObjectTypeReference): string {
    if (object.nestedName === null) {
      throw new UnwritableSdkModelException(pythonTarget, 'an inline object', 'no nested name');
    }
    return this.pythonNamingService.toNestedTypeName(object.nestedName);
  }
}
