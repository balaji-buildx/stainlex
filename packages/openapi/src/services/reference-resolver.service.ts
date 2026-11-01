import type { JsonValue } from '@stainlex/config';
import type { DiagnosticCollector } from '@stainlex/diagnostics';
import type { Ajv, ValidateFunction } from 'ajv';

import type { IOpenApiSchema } from '../interfaces/i-openapi-schema.js';
import type { ISpecDocument } from '../interfaces/i-spec-document.js';
import { openApiSchemaObjectSchema } from '../schemas/openapi-document.schema.js';
import type { SpecDiagnosticService } from './spec-diagnostic.service.js';
import type { SpecPointerService } from './spec-pointer.service.js';

/**
 * Resolves a `$ref` inside the spec, and reports one it cannot resolve.
 *
 * @remarks
 * Relative file and remote (`http(s)://`) references are bundled into the spec when it loads, so
 * the ones left are those the load could not follow and has already reported, as
 * `OAS/ReferenceNotFound` or `Schema/ExternalReference`; they are not reported again (D35).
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
   *   that is not a schema, or at another document. A file or remote reference left in the spec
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
    if (!reference.startsWith('#')) {
      return null;
    }
    const target = this.lookUp(spec, reference);
    if (target === null) {
      this.specDiagnosticService.reportReferenceNotFound(
        collector,
        this.specPointerService.locateNode(spec.positions, this.locateReference(spec, reference)),
        `The reference '${reference}' points at nothing in this spec.`,
      );
    }
    return target;
  }

  /**
   * Reads a value as a schema object, checked as a reference target is: the check an
   * `x-stainless-override-schema` value must pass before it replaces a schema (F8).
   *
   * @param value - the value, untrusted.
   * @returns the value, typed, when it is a schema object whose nested schemas are well formed;
   *   otherwise `null`.
   */
  toSchema(value: JsonValue): IOpenApiSchema | null {
    return this.validateSchema(value) ? value : null;
  }

  /**
   * Looks a reference up in the spec without reporting anything: for a second read of a reference
   * that `resolve` has already reported, or will, when it dangles.
   *
   * @param spec - the spec the reference appears in.
   * @param reference - the `$ref` value, for example `#/components/schemas/Account`.
   * @returns the schema the reference points at, or `null` when it points at nothing, at something
   *   that is not a schema, or at another document. One hop only, as `resolve`.
   */
  lookUp(spec: ISpecDocument, reference: string): IOpenApiSchema | null {
    if (!reference.startsWith('#')) {
      return null;
    }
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
   * Finds the pointer of the first `$ref` key whose value is the reference, or the root's.
   */
  private locateReference(spec: ISpecDocument, reference: string): string {
    const segments = this.findReferenceSegments(spec.document, reference, []);
    return segments === null ? '' : this.specPointerService.format(segments);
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
