import {
  type IClientOptionModel,
  type IModelTypeReference,
  type IParameterModel,
  type ISdkModel,
  PrimitiveKind,
  type TypeReference,
} from '@stainlex/sdk-model';
import {
  type ITestValueContext,
  type ITestValueOutcome,
  type ITestValueParts,
  type TestValue,
  type TestValueDeriverService,
  TestValueKind,
  UnwritableSdkModelException,
} from '@stainlex/writer-kit';

import { typescriptTarget } from '../constants/typescript-target.constant.js';
import { fileTestValueCode } from '../constants/upload-writing.constant.js';
import type { LiteralTypeService } from './literal-type.service.js';
import type { TypeScriptNamingService } from './typescript-naming.service.js';

/**
 * Writes the values the generated endpoint tests send as TypeScript (F35): the writer-kit
 * `TestValueDeriverService` derives each value, and this service writes it (task 473).
 *
 * @remarks
 * A scalar is written as its TypeScript literal, a file as `fileTestValueCode`, a list as `[a, b]`
 * and an object as `{ key: value, … }` with each wire name cased as a property key. The same value
 * always yields the same text (P3).
 */
export class TestValueService {
  /**
   * @param parts - the deriver's services: the scalar values an option placeholder takes, and the
   *   pruning of composed entries.
   * @param testValueDeriverService - derives each value.
   * @param typeScriptNamingService - cases property keys and option labels.
   * @param literalTypeService - writes a scalar as a TypeScript literal.
   */
  constructor(
    private readonly parts: ITestValueParts,
    private readonly testValueDeriverService: TestValueDeriverService,
    private readonly typeScriptNamingService: TypeScriptNamingService,
    private readonly literalTypeService: LiteralTypeService,
  ) {}

  /**
   * Derives a value for a type and writes it as TypeScript.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value, in which
   *   case the property is left out, or when a value with no valid derivation blocks it (D4).
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  renderValue(type: TypeReference, name: string, context: ITestValueContext): string | null {
    return this.renderPrunedValue(type, name, context).result;
  }

  /**
   * Derives a value for a type, takes out what has no valid derivation
   * (`TestValueDeriverService.derivePrunedValue`, T11), and writes what is left as TypeScript.
   *
   * @param type - the type to give a value.
   * @param name - the property or parameter the value is for, which a string takes as its text.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @param example - the spec example of the parameter, taken first when valid for the type;
   *   `null` for none.
   * @returns the value as TypeScript, or `null` when the type cannot hold a finite value or a value
   *   with no derivation blocks it; the optional entries left out; the values that block it.
   * @throws UnwritableSdkModelException for an enum with no member, which the SDK model never builds.
   */
  renderPrunedValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
    example: IParameterModel['example'] = null,
  ): ITestValueOutcome<string | null> {
    return this.writeOutcome(
      this.testValueDeriverService.derivePrunedValue(type, name, context, example),
    );
  }

  /**
   * Derives, prunes and writes a query parameter's value, which a list of objects (T15) or a
   * comma-joined list of several items blocks (`TestValueDeriverService.deriveQueryValue`).
   *
   * @param type - the parameter's type.
   * @param name - the parameter's name, which a string takes as its text.
   * @param context - whether optional fields are filled, and where the findings are collected.
   * @param example - the spec example of the parameter, as `renderPrunedValue` takes it.
   * @returns as `renderPrunedValue`, with such a value as the one that blocks it.
   */
  renderQueryValue(
    type: TypeReference,
    name: string,
    context: ITestValueContext,
    example: IParameterModel['example'] = null,
  ): ITestValueOutcome<string | null> {
    return this.writeOutcome(
      this.testValueDeriverService.deriveQueryValue(type, name, context, example),
    );
  }

  /**
   * Writes a placeholder for a client option the test client sets (a required option, a
   * `required_in_tests` option or a test credential option): `'My API Key'` for a string, else the
   * unconstrained value of its type (`0`, `true`). The option's configured `example` and `default`
   * are not read, so the value is a placeholder even where the option's transport is constrained by
   * the spec.
   *
   * @param option - the client option.
   * @param model - the SDK model, whose casing words the label.
   * @returns the value as TypeScript.
   */
  renderOptionValue(option: IClientOptionModel, model: ISdkModel): string {
    if (option.type === PrimitiveKind.string || option.type === PrimitiveKind.unknown) {
      return `'My ${this.typeScriptNamingService.toTitleWords(option.name, model.casing)}'`;
    }
    const value = this.parts.scalarValueService.deriveUnconstrained(option.type, option.name);
    return this.writeValue(
      typeof value === 'object' ? value : { kind: TestValueKind.scalar, value },
    );
  }

  /**
   * Writes the entries a params object sends for the declared models its body composes
   * (`TestValueDeriverService.collectComposedEntries`).
   *
   * @param composedModels - the models, `IMethodModel.paramsComposedModels`.
   * @param ownWireNames - the params object's own fields, which a composed model's field of the
   *   same name yields to, so no key is written twice.
   * @param context - whether optional fields are filled, the SDK model, and the models in progress.
   * @returns one `key: value` entry per field, in composition order, with what has no valid
   *   derivation taken out as an object's entries are (`TestValueOmissionService.pruneObject`, T11).
   */
  renderComposedEntries(
    composedModels: readonly IModelTypeReference[],
    ownWireNames: readonly string[],
    context: ITestValueContext,
  ): ITestValueOutcome<string[]> {
    const { typeScriptNamingService } = this;
    const ownKeys = ownWireNames.map((name) => typeScriptNamingService.toPropertyKey(name));
    const entries = this.testValueDeriverService
      .collectComposedEntries(composedModels, context)
      .filter(({ wireName }) => !ownKeys.includes(typeScriptNamingService.toPropertyKey(wireName)));
    const outcome = this.parts.testValueOmissionService.pruneObject({
      kind: TestValueKind.object,
      entries,
    });
    return {
      ...outcome,
      result: (outcome.result?.entries ?? []).map(
        ({ wireName, value }) =>
          `${typeScriptNamingService.toPropertyKey(wireName)}: ${this.writeValue(value)}`,
      ),
    };
  }

  /** Writes a scalar test value as its TypeScript literal: a string single-quoted, `null` as `null`. */
  private writeLiteral(value: string | number | boolean | null): string {
    return value === null ? 'null' : this.literalTypeService.renderLiteral(value);
  }

  /** Writes a pruned value as TypeScript, keeping what was left out and what blocks it. */
  private writeOutcome(
    outcome: ITestValueOutcome<TestValue | null>,
  ): ITestValueOutcome<string | null> {
    return { ...outcome, result: outcome.result === null ? null : this.writeValue(outcome.result) };
  }

  /**
   * Writes a structured value as TypeScript: a scalar as its literal (`writeLiteral`), a file as
   * `fileTestValueCode`, a list as `[a, b]`, an object as `{ key: value, … }` with each wire name
   * cased as a property key, `{}` with no entry, and an ambiguous value as the value it holds.
   *
   * @throws UnwritableSdkModelException for a value with no derivation, which is pruned first.
   */
  private writeValue(value: TestValue): string {
    switch (value.kind) {
      case TestValueKind.scalar:
        return this.writeLiteral(value.value);
      case TestValueKind.file:
        return fileTestValueCode;
      case TestValueKind.list:
        return `[${value.items.map((item) => this.writeValue(item)).join(', ')}]`;
      case TestValueKind.object: {
        const entries = value.entries.map(
          (entry) =>
            `${this.typeScriptNamingService.toPropertyKey(entry.wireName)}: ${this.writeValue(entry.value)}`,
        );
        return entries.length === 0 ? '{}' : `{ ${entries.join(', ')} }`;
      }
      case TestValueKind.ambiguous:
        return this.writeValue(value.value);
      case TestValueKind.omitted:
        throw new UnwritableSdkModelException(
          typescriptTarget,
          `a test value for ${value.name}`,
          'a value with no derivation is pruned before it is written, so reaching it is a bug',
        );
    }
  }
}
