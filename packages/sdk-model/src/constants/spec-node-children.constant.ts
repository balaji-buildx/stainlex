import { SpecNodeKind } from '../enums/spec-node-kind.enum.js';
import type { ISpecNodeChildren } from '../interfaces/i-spec-node-children.js';

const schemaChildren: ISpecNodeChildren = {
  named: {
    properties: SpecNodeKind.propertiesMap,
    items: SpecNodeKind.schema,
    prefixItems: SpecNodeKind.schemaList,
    allOf: SpecNodeKind.schemaList,
    oneOf: SpecNodeKind.variantList,
    anyOf: SpecNodeKind.variantList,
    not: SpecNodeKind.schema,
    additionalProperties: SpecNodeKind.schema,
  },
  other: null,
  isNameMap: false,
};

/**
 * What the children of each kind of spec node are, which is how the scan knows a schema from a
 * parameter from an `info` object without resolving anything.
 *
 * @remarks
 * A key not listed under a kind is `other`: read for extensions, but with no placement. Values the
 * scan never enters (`example`, `examples`, `default`, `enum`, `const`, and any extension's value)
 * are data, not spec nodes, and are skipped by the scan itself.
 */
export const specNodeChildren: Readonly<Record<SpecNodeKind, ISpecNodeChildren>> = {
  [SpecNodeKind.root]: {
    named: {
      paths: SpecNodeKind.pathsMap,
      webhooks: SpecNodeKind.pathsMap,
      components: SpecNodeKind.components,
    },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.pathsMap]: { named: {}, other: SpecNodeKind.pathItem, isNameMap: false },
  [SpecNodeKind.pathItem]: {
    named: {
      get: SpecNodeKind.operation,
      put: SpecNodeKind.operation,
      post: SpecNodeKind.operation,
      delete: SpecNodeKind.operation,
      options: SpecNodeKind.operation,
      head: SpecNodeKind.operation,
      patch: SpecNodeKind.operation,
      trace: SpecNodeKind.operation,
      parameters: SpecNodeKind.parameterList,
    },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.operation]: {
    named: {
      parameters: SpecNodeKind.parameterList,
      requestBody: SpecNodeKind.requestBody,
      responses: SpecNodeKind.responsesMap,
      callbacks: SpecNodeKind.callbacksMap,
    },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.parameterList]: { named: {}, other: SpecNodeKind.parameter, isNameMap: true },
  [SpecNodeKind.parameter]: {
    named: { schema: SpecNodeKind.parameterSchema, content: SpecNodeKind.contentMap },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.parametersMap]: { named: {}, other: SpecNodeKind.parameter, isNameMap: true },
  [SpecNodeKind.requestBody]: {
    named: { content: SpecNodeKind.requestBodyContentMap },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.requestBodiesMap]: {
    named: {},
    other: SpecNodeKind.requestBody,
    isNameMap: true,
  },
  [SpecNodeKind.requestBodyContentMap]: {
    named: {},
    other: SpecNodeKind.requestBodyMediaType,
    isNameMap: true,
  },
  [SpecNodeKind.requestBodyMediaType]: {
    named: { schema: SpecNodeKind.requestBodySchema },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.contentMap]: { named: {}, other: SpecNodeKind.mediaType, isNameMap: true },
  [SpecNodeKind.mediaType]: {
    named: { schema: SpecNodeKind.schema },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.responsesMap]: { named: {}, other: SpecNodeKind.response, isNameMap: false },
  [SpecNodeKind.response]: {
    named: { content: SpecNodeKind.contentMap, headers: SpecNodeKind.headersMap },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.headersMap]: { named: {}, other: SpecNodeKind.header, isNameMap: true },
  [SpecNodeKind.header]: {
    named: { schema: SpecNodeKind.schema, content: SpecNodeKind.contentMap },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.callbacksMap]: { named: {}, other: SpecNodeKind.callback, isNameMap: true },
  [SpecNodeKind.callback]: { named: {}, other: SpecNodeKind.pathItem, isNameMap: false },
  [SpecNodeKind.components]: {
    named: {
      schemas: SpecNodeKind.schemasMap,
      parameters: SpecNodeKind.parametersMap,
      requestBodies: SpecNodeKind.requestBodiesMap,
      responses: SpecNodeKind.responsesMap,
      headers: SpecNodeKind.headersMap,
      securitySchemes: SpecNodeKind.securitySchemesMap,
      pathItems: SpecNodeKind.pathsMap,
      callbacks: SpecNodeKind.callbacksMap,
    },
    other: SpecNodeKind.other,
    isNameMap: false,
  },
  [SpecNodeKind.schemasMap]: { named: {}, other: SpecNodeKind.schema, isNameMap: true },
  [SpecNodeKind.securitySchemesMap]: {
    named: {},
    other: SpecNodeKind.securityScheme,
    isNameMap: true,
  },
  [SpecNodeKind.securityScheme]: { named: {}, other: SpecNodeKind.other, isNameMap: false },
  [SpecNodeKind.schema]: schemaChildren,
  [SpecNodeKind.parameterSchema]: schemaChildren,
  [SpecNodeKind.requestBodySchema]: schemaChildren,
  [SpecNodeKind.propertiesMap]: { named: {}, other: SpecNodeKind.property, isNameMap: true },
  [SpecNodeKind.property]: schemaChildren,
  [SpecNodeKind.schemaList]: { named: {}, other: SpecNodeKind.schema, isNameMap: true },
  [SpecNodeKind.variantList]: { named: {}, other: SpecNodeKind.unionVariant, isNameMap: true },
  [SpecNodeKind.unionVariant]: schemaChildren,
  [SpecNodeKind.other]: { named: {}, other: SpecNodeKind.other, isNameMap: false },
};

/** Keys whose values are data (examples, defaults, enum values), never spec nodes. */
export const specDataKeys: readonly string[] = ['example', 'examples', 'default', 'enum', 'const'];
