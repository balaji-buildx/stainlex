import {
  HttpMethod,
  type IMethodModel,
  RequestEncoding,
  ResponseKind,
  type TypeReference,
  TypeReferenceKind,
} from '@stainlex/sdk-model';
import { UnwritableSdkModelException } from '@stainlex/writer-kit';

import { pythonImports } from '../constants/python-imports.constant.js';
import { pythonTarget } from '../constants/python-target.constant.js';
import { PythonTypeSide } from '../enums/python-type-side.enum.js';
import type { IPythonTypeScope } from '../interfaces/i-python-type-scope.js';
import type { IResourceMethodContext } from '../interfaces/i-resource-method-context.js';
import type { IResourcePageParts } from '../interfaces/i-resource-page-parts.js';
import type { IRefusalCheck } from '../interfaces/i-refusal-check.js';
import type { PythonAnnotationService } from './python-annotation.service.js';
import type { PythonNamingService } from './python-naming.service.js';

/** The HTTP methods a pinned SDK pages: GET (A) and POST (H). */
const pagedHttpMethods: ReadonlySet<HttpMethod> = new Set([HttpMethod.get, HttpMethod.post]);

/**
 * Reads the page a paginated method returns (F13), which the method writes as a call to the
 * resource's `_get_api_list`.
 *
 * @remarks
 * The shapes are the observed ones:
 * - the sync method returns `Sync<Page>[Item]`; the async twin is a plain `def` (no `await`, the sync
 *   `maybe_transform`) returning `AsyncPaginator[Item, Async<Page>[Item]]`
 *   (`A resources/models.py:89-152,220-283@40155da`; `H resources/workspaces/peers/peers.py:154-173,524,537,570-576@9be4f05`);
 * - the page class is named by the scheme as `pagination.py` names it, and imported from it
 *   (`A resources/models.py:16-17@40155da`);
 * - the call passes `page=` after the path, `body=` before `options=`, `model=` with the item, and
 *   `method="post"` last for a POST (`H resources/workspaces/peers/peers.py:154-173@9be4f05`, the
 *   item and the method at `:171-172`).
 *
 * A method whose scheme the writer refuses is still read: the scheme's own refusal, at
 * `pagination[<i>]`, refuses the SDK. Refused (`Unsupported/NotYetWritten`), as no pinned SDK shows
 * them: a paginated method that streams, that sends a body that is not JSON, whose response is not
 * JSON, whose HTTP method is neither GET nor POST, or whose item is not a declared model.
 */
export class ResourcePagePartsService {
  /**
   * @param pythonAnnotationService - types the item.
   * @param pythonNamingService - names the page class.
   */
  constructor(
    private readonly pythonAnnotationService: PythonAnnotationService,
    private readonly pythonNamingService: PythonNamingService,
  ) {}

  /**
   * Reads one method's page.
   *
   * @param method - the method.
   * @param context - the written models, the casing and whether the method is the async twin's.
   * @param scope - the argument scope, naming the method on a refusal.
   * @returns the page, or `null` for a method that is not paginated.
   * @throws UnwritableSdkModelException for a paginated shape no pinned SDK shows.
   */
  findPageParts(
    method: IMethodModel,
    context: IResourceMethodContext,
    scope: IPythonTypeScope,
  ): IResourcePageParts | null {
    const { pagination } = method;
    if (pagination === null) {
      return null;
    }
    const { itemType } = pagination;
    const refusal = this.findPageRefusal(method, itemType, context);
    if (refusal !== null) {
      throw new UnwritableSdkModelException(pythonTarget, scope.subject, refusal);
    }
    const item = this.pythonAnnotationService.toAnnotation(itemType, {
      ...scope,
      side: PythonTypeSide.model,
    });
    const className = this.pythonNamingService.toTypeName(pagination.schemeName, context.casing);
    const pageClass = `${context.isAsync ? 'Async' : 'Sync'}${className}`;
    const page = {
      text: `${pageClass}[${item.text}]`,
      imports: [
        ...item.imports,
        { module: 'pagination', name: `Sync${className}`, isPackageModule: true },
        { module: 'pagination', name: `Async${className}`, isPackageModule: true },
      ],
    };
    const returnType = context.isAsync
      ? {
          text: `AsyncPaginator[${item.text}, ${page.text}]`,
          imports: [...page.imports, pythonImports.asyncPaginator],
        }
      : page;
    return { page, item, returnType };
  }

  /**
   * Says why a paginated method cannot be written (see the class remarks).
   *
   * @returns the first reason, or `null` when it can.
   */
  private findPageRefusal(
    method: IMethodModel,
    itemType: TypeReference,
    context: IResourceMethodContext,
  ): string | null {
    const { requestEncoding, responseKind, httpMethod } = method;
    const isDeclaredItem =
      itemType.kind === TypeReferenceKind.model &&
      !itemType.isNullable &&
      context.modelsByName.has(itemType.name);
    const refusals: readonly IRefusalCheck[] = [
      { isRefused: method.streaming !== null, reason: 'a paginated stream' },
      {
        isRefused: requestEncoding !== null && requestEncoding !== RequestEncoding.json,
        reason: `a paginated method with a ${requestEncoding ?? ''} body`,
      },
      {
        isRefused: responseKind !== ResponseKind.json,
        reason: `a paginated method with a ${responseKind} response`,
      },
      {
        isRefused: !pagedHttpMethods.has(httpMethod),
        reason: `a paginated ${httpMethod.toUpperCase()}, which no pinned Python SDK shows`,
      },
      { isRefused: !isDeclaredItem, reason: 'a page item that is not a declared model' },
    ];
    return refusals.find(({ isRefused }) => isRefused)?.reason ?? null;
  }
}
