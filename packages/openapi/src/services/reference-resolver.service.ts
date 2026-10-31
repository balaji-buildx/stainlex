import type { DiagnosticCollector, ISpecLocation } from '@stainlex/diagnostics';
import type { Ajv, ValidateFunction } from 'ajv';

import { remoteReference } from '../constants/spec-version.constant.js';
import type { IOpenApiSchema } from '../interfaces/i-openapi-schema.js';
import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { openApiSchemaObjectSchema } from '../schemas/openapi-document.schema.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Resolves a `$ref` inside the spec, and reports one it cannot resolve.
 *
 * @remarks
 * Relative file references are bundled into the spec when it loads, so the ones left are those the
 * load could not resolve and has already reported; they are not reported again. Remote
 * (`http(s)://`) references are reported and never fetched (P8). F1 names
 * `Schema/ExternalReference` for a remote one; until that code is catalogued it is
 * `OAS/ReferenceNotFound`.
 */
export class ReferenceResolverService {
  private readonly validateSchema: ValidateFunction<IOpenApiSchema>;

  /**
   * @param ajv - the shared Ajv instance. It must allow union types.
   * @param specPointerService - parses JSON pointers and locates nodes.
   * @param specDiagnosticService - records the findings.
   */
  constructor(
    ajv: Ajv,
    private readonly specPointerService: SpecPointerService,
    private readonly specDiagnosticService: SpecDiagnosticService,
  ) {
    this.validateSchema = ajv.compile<IOpenApiSchema>(openApiSchemaObjectSchema);
  }

  /**
   * Looks a reference up in the spec.
   *
   * @param spec - the spec the reference appears in.
   * @param reference - the `$ref` value, for example `#/components/schemas/Account`.
   * @param collector - receives `OAS/ReferenceNotFound` when the reference does not resolve.
   * @returns the schema the reference points at, or `null` when it points at nothing, at something
   *   that is not a schema, or at another document. A relative file reference left in the spec
   *   is `null` with no finding, because loading reported it at its `$ref`.
   * @remarks
   * One hop only. A schema that refers to itself (`Node.next` is a `Node`) resolves to the schema
   * and its own `$ref` stays a string, so a cycle is a graph edge and the lookup never recurses
   * (F1). The finding is placed at the first `$ref` in the spec whose value is `reference`, because
   * the reference alone does not say which use it came from, and in the file that `$ref` was read
   * from.
   */
  resolve(
    spec: ISpecDocument,
    reference: string,
    collector: DiagnosticCollector,
  ): IOpenApiSchema | null {
    if (!reference.startsWith('#') && !remoteReference.test(reference)) {
      return null;
    }
    const problem = this.describeUnsupported(reference);
    const target = problem === null ? this.lookUp(spec, reference) : null;
    if (target === null) {
      this.specDiagnosticService.reportReferenceNotFound(
        collector,
        this.locateReference(spec, reference),
        problem ?? `The reference '${reference}' points at nothing in this spec.`,
      );
    }
    return target;
  }

  /**
   * Says why a reference is out of scope, or `null` for an internal one.
   */
  private describeUnsupported(reference: string): string | null {
    return reference.startsWith('#')
      ? null
      : `The reference '${reference}' is remote. Remote references are never fetched and are not supported yet.`;
  }

  private lookUp(spec: ISpecDocument, reference: string): IOpenApiSchema | null {
    const segments = this.parseFragment(reference.slice(1));
    if (segments === null) {
      return null;
    }
    const target = this.walk(spec.document, segments);
    return this.validateSchema(target) ? target : null;
  }

  /**
   * Percent-decodes a URI fragment and splits it as a JSON pointer.
   */
  private parseFragment(fragment: string): readonly string[] | null {
    try {
      return this.specPointerService.parse(decodeURIComponent(fragment));
    } catch {
      return null;
    }
  }

  /**
   * Follows segments from a node. Only a node's own keys are followed, so a segment such as
   * `constructor` or `__proto__` finds nothing.
   */
  private walk(root: unknown, segments: readonly string[]): unknown {
    let node = root;
    for (const segment of segments) {
      if (typeof node !== 'object' || node === null || !Object.hasOwn(node, segment)) {
        return null;
      }
      node = Reflect.get(node, segment);
    }
    return node;
  }

  /**
   * Finds the position of the first `$ref` key whose value is the reference, or of the root.
   */
  private locateReference(spec: ISpecDocument, reference: string): ISpecLocation | null {
    const segments = this.findReferenceSegments(spec.document, reference, []);
    const jsonPointer = segments === null ? '' : this.specPointerService.format(segments);
    return this.specPointerService.locateNearest(spec.positions, jsonPointer);
  }

  private findReferenceSegments(
    node: unknown,
    reference: string,
    segments: readonly string[],
  ): readonly string[] | null {
    if (typeof node !== 'object' || node === null) {
      return null;
    }
    for (const [key, child] of Object.entries(node)) {
      if (key === '$ref' && child === reference) {
        return [...segments, key];
      }
      const found = this.findReferenceSegments(child, reference, [...segments, key]);
      if (found !== null) {
        return found;
      }
    }
    return null;
  }
}
