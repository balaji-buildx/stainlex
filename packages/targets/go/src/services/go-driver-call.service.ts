import {
  type IMethodModel,
  type IParameterModel,
  type IResourceModel,
  type ISdkModel,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { goTarget } from '../constants/go-target.constant.js';
import {
  listBodyFields,
  listParamsFields,
  listPathArguments,
  listWrittenMethods,
  listWrittenResources,
} from '../constants/go-written-scope.constant.js';
import { GoSurface } from '../enums/go-surface.enum.js';
import type { IGoDriverFileParts } from '../interfaces/i-go-driver-file-parts.js';
import type { IGoTypeContext } from '../interfaces/i-go-type-context.js';

/** The head of an invocation's function literal, whose body follows on the next lines. */
const invocationHead = 'func(ctx context.Context, opts []option.RequestOption) callOutcome {';

/** What a call case returns when an argument cannot be read. */
const argumentFaultLines = ['\t\t\treturn nil, err', '\t\t}'];

/** How a model's raw JSON is read on each surface: from the model on v2, its metadata on v1. */
const rawJsonAccessors: Readonly<Record<GoSurface, string>> = {
  [GoSurface.v1]: '.JSON.RawJSON()',
  [GoSurface.v2]: '.RawJSON()',
};

/**
 * Writes the driver's `prepareCall` cases (M5 task 461): one per written method, by its neutral
 * `<resource>.<method>` name, which reads the call's arguments into typed values and returns the
 * invocation `main.go` runs in the call's mode. Go cannot call a method by name, so there is no
 * reflection: every case is written from the SDK model, as the writer writes the method.
 *
 * @remarks
 * - The arguments are the method's: each path argument, a `string`, then its params struct, the
 *   body fields on v1 and every params field on v2 (`GoServiceRenderer`), each set by its Go field
 *   name. An argument the method does not take is a fault, as is a required one left out.
 * - On v2 a field is decoded straight into its declared type: `param.Opt` reads JSON itself, and an
 *   absent key leaves it omitted. On v1 a field is set through the SDK's `F`, or `Null` for a JSON
 *   null; a field holding a model is set through `Raw`, since a v1 params struct cannot be decoded
 *   from JSON. Neither needs the field's type named, so no `param` package is imported.
 * - A model is reported by the JSON the API sent for it, read through `RawJSON()`; a list of models
 *   by each one's; any other result as Go encodes it; no result as `null`.
 */
export class GoDriverCallService {
  /**
   * @param parts - the writer's naming, result-type and surface services.
   */
  constructor(private readonly parts: IGoDriverFileParts) {}

  /**
   * Writes every written method's case, in the writer's order.
   *
   * @param context - the SDK model and the naming of its surface.
   * @returns the case lines.
   */
  buildCallCases(context: IGoTypeContext): string[] {
    return listWrittenResources(context.model.resources).flatMap((resource) =>
      listWrittenMethods(resource.methods).flatMap((method) =>
        this.buildCallCase(resource, method, context),
      ),
    );
  }

  /** One method's case: check and read its arguments, then return its invocation. */
  private buildCallCase(
    resource: IResourceModel,
    method: IMethodModel,
    context: IGoTypeContext,
  ): string[] {
    const pathArguments = listPathArguments(method);
    const fields = this.listFields(method, context);
    const streamSwitch = method.streaming?.paramDiscriminator ?? null;
    const wireNames = [
      ...[...pathArguments, ...fields].map(({ wireName }) => wireName),
      ...(streamSwitch === null ? [] : [streamSwitch]),
    ].map((wireName) => `, "${wireName}"`);
    const { namingContext } = context;
    const callArguments = [
      'ctx',
      ...pathArguments.map((_parameter, index) => `arg${index}`),
      ...(fields.length > 0 ? ['body'] : []),
      'opts...',
    ];
    const resourceName = this.parts.goNamingService.toExportedName(resource.name, namingContext);
    return [
      `\tcase "${resource.name}.${method.name}":`,
      `\t\tif err := checkArgs(call.Args${wireNames.join('')}); err != nil {`,
      ...argumentFaultLines,
      ...pathArguments.flatMap((parameter, index) => [
        `\t\targ${index}, err := requireArg[string](call.Args, "${parameter.wireName}")`,
        '\t\tif err != nil {',
        ...argumentFaultLines,
      ]),
      ...this.buildBodyLines(resource, method, fields, context),
      ...this.buildReturnLines(method, `client.${resourceName}`, callArguments.join(', '), context),
    ];
  }

  /**
   * The case's return: a streaming method's `consumeStream`, after its awaited twin when a param
   * switches it, a paginated method's prepared call, or the plain `await`.
   */
  private buildReturnLines(
    method: IMethodModel,
    service: string,
    callArguments: string,
    context: IGoTypeContext,
  ): string[] {
    const call = `${service}.${this.parts.goNamingService.toMethodName(method.name, context.namingContext)}(${callArguments})`;
    if (method.streaming !== null) {
      const streamingName = this.parts.goStreamingMethodService.toMethodName(
        method,
        context.namingContext,
      );
      return this.buildStreamLines(
        method,
        call,
        `${service}.${streamingName}(${callArguments})`,
        context,
      );
    }
    if (method.pagination === null) {
      return this.buildAwaitLines(method, call, context);
    }
    const autoPagingName = this.parts.paginationSchemeService.toAutoPagingMethodName(
      method,
      context,
    );
    return this.buildPagedLines(
      method,
      call,
      `${service}.${autoPagingName}(${callArguments})`,
      context,
    );
  }

  /**
   * A streaming method's prepared call (v2; v1 refuses streaming): `consumeStream` reads each item
   * of its `<Method>Streaming` stream by the JSON the API sent (`streamResult`). When a param
   * switches it, the call's switch argument picks the method: `true` the stream, else the awaited
   * method, which the SDK sends without the switch (`isStreamSwitch`).
   */
  private buildStreamLines(
    method: IMethodModel,
    call: string,
    streamCall: string,
    context: IGoTypeContext,
  ): string[] {
    const eventTypeName = this.parts.goStreamingMethodService.toEventTypeName(method, context);
    const streamLines = [
      `\t\treturn &preparedCall{consumeStream: func(ctx context.Context, opts []option.RequestOption, breakAfter int) callOutcome {`,
      `\t\t\treturn streamResult[sdk.${eventTypeName}](${streamCall}, breakAfter)`,
      '\t\t}}, nil',
    ];
    const streamSwitch = method.streaming?.paramDiscriminator ?? null;
    if (streamSwitch === null) {
      return streamLines;
    }
    return [
      '\t\tvar isStreamed bool',
      `\t\tif _, err := decodeArg(call.Args, "${streamSwitch}", false, &isStreamed); err != nil {`,
      ...argumentFaultLines,
      '\t\tif isStreamed {',
      ...streamLines.map((line) => `\t${line}`),
      '\t\t}',
      ...this.buildAwaitLines(method, call, context),
    ];
  }

  /** The plain prepared call: `await` runs the method and reports its result. */
  private buildAwaitLines(method: IMethodModel, call: string, context: IGoTypeContext): string[] {
    return [
      `\t\treturn &preparedCall{await: ${invocationHead}`,
      ...this.buildResultLines(method, call, context),
      '\t\t}}, nil',
    ];
  }

  /**
   * A paginated method's prepared call (v2; v1 refuses pagination): `await` reports the first page
   * by the JSON the API sent for it; `pages` reports each page's items, following `GetNextPage`
   * until it returns no page; `iterateAll` reports every item of the method's `<Method>AutoPaging`
   * pager, read with `Next` and `Current`, then `Err`.
   */
  private buildPagedLines(
    method: IMethodModel,
    call: string,
    autoPagingCall: string,
    context: IGoTypeContext,
  ): string[] {
    const itemsField = this.requireItemsFieldName(method, context);
    return [
      '\t\treturn &preparedCall{',
      `\t\t\tawait: ${invocationHead}`,
      ...[...this.buildErrorLines(call), '\t\t\treturn rawResult(res.RawJSON())'].map(
        (line) => `\t${line}`,
      ),
      '\t\t\t},',
      `\t\t\tpages: ${invocationHead}`,
      `\t\t\t\tpage, err := ${call}`,
      '\t\t\t\tpages := [][]string{}',
      '\t\t\t\tfor err == nil && page != nil {',
      `\t\t\t\t\titems := make([]string, 0, len(page.${itemsField}))`,
      `\t\t\t\t\tfor _, item := range page.${itemsField} {`,
      '\t\t\t\t\t\titems = append(items, item.RawJSON())',
      '\t\t\t\t\t}',
      '\t\t\t\t\tpages = append(pages, items)',
      '\t\t\t\t\tpage, err = page.GetNextPage()',
      '\t\t\t\t}',
      '\t\t\t\tif err != nil {',
      '\t\t\t\t\treturn errorOutcome(err)',
      '\t\t\t\t}',
      '\t\t\t\treturn rawPagesResult(pages)',
      '\t\t\t},',
      `\t\t\titerateAll: ${invocationHead}`,
      `\t\t\t\tpager := ${autoPagingCall}`,
      '\t\t\t\titems := []string{}',
      '\t\t\t\tfor pager.Next() {',
      '\t\t\t\t\titems = append(items, pager.Current().RawJSON())',
      '\t\t\t\t}',
      '\t\t\t\tif err := pager.Err(); err != nil {',
      '\t\t\t\t\treturn errorOutcome(err)',
      '\t\t\t\t}',
      '\t\t\t\treturn rawListResult(items)',
      '\t\t\t},',
      '\t\t}, nil',
    ];
  }

  /**
   * The Go field of a paginated method's page that holds its items, from its scheme's page.
   *
   * @throws UnwritableSdkModelException when the scheme is not written (a missed shape).
   */
  private requireItemsFieldName(method: IMethodModel, context: IGoTypeContext): string {
    const scheme = context.model.paginationSchemes.find(
      ({ name }) => name === method.pagination?.schemeName,
    );
    const page =
      scheme === undefined
        ? null
        : this.parts.paginationSchemeService.resolveScheme(scheme, context).page;
    if (page === null) {
      throw new UnwritableSdkModelException(goTarget, `method ${method.name}`, 'its pagination');
    }
    return page.itemsFieldName;
  }

  /** The params fields the method's struct holds on its surface. */
  private listFields(method: IMethodModel, context: IGoTypeContext): IParameterModel[] {
    return context.namingContext.surface === GoSurface.v1
      ? listBodyFields(method)
      : listParamsFields(method);
  }

  /** The params struct, each field set from its argument. */
  private buildBodyLines(
    resource: IResourceModel,
    method: IMethodModel,
    fields: readonly IParameterModel[],
    context: IGoTypeContext,
  ): string[] {
    if (fields.length === 0) {
      return [];
    }
    const { namingContext } = context;
    const typeName = this.parts.goNamingService.toParamsTypeName(
      resource.name,
      method.name,
      namingContext,
    );
    return [
      `\t\tbody := sdk.${typeName}{}`,
      ...fields.flatMap((parameter) => [
        `\t\tif ${this.toFieldSetter(parameter, context)}; err != nil {`,
        ...argumentFaultLines,
      ]),
    ];
  }

  /** The statement that sets one field from its argument, as the surface takes it. */
  private toFieldSetter(parameter: IParameterModel, context: IGoTypeContext): string {
    const { namingContext } = context;
    const fieldName =
      namingContext.surface === GoSurface.v1
        ? this.parts.v1TypeService.toFieldName(parameter.name, context)
        : this.parts.responseTypeService.toFieldName(parameter.name, context);
    const head = `call.Args, "${parameter.wireName}", ${String(parameter.isRequired)}, &body.${fieldName}`;
    if (namingContext.surface === GoSurface.v2) {
      return `_, err := decodeArg(${head})`;
    }
    return this.isDecodable(parameter.type, context.model)
      ? `err := setField(${head}, sdk.F, sdk.Null)`
      : `err := setRawField(${head}, sdk.Raw)`;
  }

  /**
   * Whether a v1 field's value type decodes from JSON: a primitive, an enum, or a list of those. A
   * model, a union or a map does not, as its params form holds `param.Field`s.
   */
  private isDecodable(type: TypeReference, model: ISdkModel): boolean {
    if (type.kind === TypeReferenceKind.array) {
      return this.isDecodable(type.items, model);
    }
    if (type.kind === TypeReferenceKind.model) {
      const definition = model.models.find(({ name }) => name === type.name);
      return definition?.nonObjectType?.kind === TypeReferenceKind.enum;
    }
    return type.kind === TypeReferenceKind.primitive || type.kind === TypeReferenceKind.enum;
  }

  /**
   * The invocation's body: the call, then its result reported by its kind.
   *
   * @throws UnwritableSdkModelException when the surface cannot write the response (a missed shape).
   */
  private buildResultLines(method: IMethodModel, call: string, context: IGoTypeContext): string[] {
    const { surface } = context.namingContext;
    const resultType =
      surface === GoSurface.v1
        ? this.parts.v1TypeService.toMethodResultType(method, context)
        : this.parts.responseTypeService.toMethodResultType(method, context);
    if (resultType === undefined) {
      throw new UnwritableSdkModelException(goTarget, `method ${method.name}`, 'its response');
    }
    const { responseType } = method;
    if (resultType === null || responseType === null) {
      return [`\t\t\treturn emptyResult(${call})`];
    }
    const accessor = rawJsonAccessors[surface];
    if (this.isObjectModel(responseType, context.model)) {
      return [...this.buildErrorLines(call), `\t\t\treturn rawResult(res${accessor})`];
    }
    if (
      responseType.kind === TypeReferenceKind.array &&
      this.isObjectModel(responseType.items, context.model)
    ) {
      return [
        ...this.buildErrorLines(call),
        '\t\t\titems := make([]string, 0, len(*res))',
        '\t\t\tfor _, item := range *res {',
        `\t\t\t\titems = append(items, item${accessor})`,
        '\t\t\t}',
        '\t\t\treturn rawListResult(items)',
      ];
    }
    return [`\t\t\treturn valueResult(${call})`];
  }

  /** The call, with its error reported. */
  private buildErrorLines(call: string): string[] {
    return [
      `\t\t\tres, err := ${call}`,
      '\t\t\tif err != nil {',
      '\t\t\t\treturn errorOutcome(err)',
      '\t\t\t}',
    ];
  }

  /** Whether a type names a declared object model, which both surfaces write with its raw JSON. */
  private isObjectModel(type: TypeReference, model: ISdkModel): boolean {
    return (
      type.kind === TypeReferenceKind.model &&
      model.models.find(({ name }) => name === type.name)?.nonObjectType === null
    );
  }
}
