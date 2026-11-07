import type { ReferenceResolverService } from '@stainlex/openapi';

import type { EnumModelService } from '../services/enum-model.service.js';
import type { NormalizerService } from '../services/normalizer.service.js';
import type { ObjectConstraintService } from '../services/object-constraint.service.js';
import type { NamingOverrideExtensionService } from '../services/naming-override-extension.service.js';
import type { ObjectModelService } from '../services/object-model.service.js';
import type { PrimitiveModelService } from '../services/primitive-model.service.js';
import type { SchemaReferenceWalkService } from '../services/schema-reference-walk.service.js';
import type { SchemaDiagnosticService } from '../services/schema-diagnostic.service.js';
import type { SchemaExtensionService } from '../services/schema-extension.service.js';
import type { UnionModelService } from '../services/union-model.service.js';
import type { UploadSchemaWalkService } from '../services/upload-schema-walk.service.js';

/**
 * The collaborators `TypeReferenceService` delegates to.
 */
export interface ITypeReferenceParts {
  /** Resolves a `$ref` one hop, reporting one that dangles. */
  referenceResolverService: ReferenceResolverService;
  /** Follows `$ref` chains and steps a walk into a reference or a child schema. */
  schemaReferenceWalkService: SchemaReferenceWalkService;
  /** Raises the schema findings once per schema. */
  schemaDiagnosticService: SchemaDiagnosticService;
  /** Hands each schema's extensions, its naming overrides and array suffix, to its type. */
  schemaExtensionService: SchemaExtensionService;
  /** Reports a schema's naming overrides that no type carries. */
  namingOverrideExtensionService: NamingOverrideExtensionService;
  /** Types a `const` or an `enum`. */
  enumModelService: EnumModelService;
  /** Types a `oneOf` or `anyOf`: names and discriminates its entries. */
  unionModelService: UnionModelService;
  /** Types an object and merges its `allOf`, and a lone `allOf` with the keywords beside it. */
  objectModelService: ObjectModelService;
  /** Shares a `$ref`'d schema under normalizer V2, or warns of its inlining under V1. */
  normalizerService: NormalizerService;
  /** Types a scalar, and builds the `unknown` type. */
  primitiveModelService: PrimitiveModelService;
  /** Applies the `required` written beside a union to its variants. */
  objectConstraintService: ObjectConstraintService;
  /**
   * Tells whether a `$ref` in a multipart body holds a file, so it is expanded there rather than
   * shared with its JSON uses (F15, M2b task 69).
   */
  uploadSchemaWalkService: UploadSchemaWalkService;
}
