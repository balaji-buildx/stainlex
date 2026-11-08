import { type IConfigModule, KeyPathService } from '@stainlex/config';
import type {
  IOpenapiModule,
  ReferenceResolverService,
  SpecPointerService,
} from '@stainlex/openapi';

import type { ISchemaReaderServices } from './interfaces/i-schema-reader-services.js';
import type { ITypeReferenceParts } from './interfaces/i-type-reference-parts.js';
import type { ISdkModelSharedServices } from './interfaces/i-sdk-model-shared-services.js';
import { CarriedExtensionService } from './services/carried-extension.service.js';
import { DurationService } from './services/duration.service.js';
import { EnumModelService } from './services/enum-model.service.js';
import { MediaTypeChoiceService } from './services/media-type-choice.service.js';
import { ModelNamingService } from './services/model-naming.service.js';
import { NestedTypeNamingService } from './services/nested-type-naming.service.js';
import { NormalizerService } from './services/normalizer.service.js';
import { ObjectConstraintService } from './services/object-constraint.service.js';
import { ObjectModelService } from './services/object-model.service.js';
import { ParameterSerialisationService } from './services/parameter-serialisation.service.js';
import { PrimitiveModelService } from './services/primitive-model.service.js';
import { NamingOverrideExtensionService } from './services/naming-override-extension.service.js';
import { PropertyExtensionService } from './services/property-extension.service.js';
import { SchemaDiagnosticService } from './services/schema-diagnostic.service.js';
import { SchemaReferenceWalkService } from './services/schema-reference-walk.service.js';
import { SchemaExtensionService } from './services/schema-extension.service.js';
import { SecuritySchemeCheckService } from './services/security-scheme-check.service.js';
import { SecuritySchemeSourceService } from './services/security-scheme-source.service.js';
import { TargetAttributeService } from './services/target-attribute.service.js';
import { TypeReferenceService } from './services/type-reference.service.js';
import { StreamingHandlerService } from './services/streaming-handler.service.js';
import { StreamingModelService } from './services/streaming-model.service.js';
import { UnionModelService } from './services/union-model.service.js';
import { UploadSchemaWalkService } from './services/upload-schema-walk.service.js';

/**
 * Builds the stateless schema, naming and type services every part shares, each once.
 *
 * @param openapiModule - the openapi services: the reference resolver and the pointer service.
 * @param configModule - the edition service that answers whether normalizer V2 is on.
 * @returns the shared services.
 */
export function createSchemaModelServices(
  openapiModule: IOpenapiModule,
  configModule: IConfigModule,
): ISdkModelSharedServices {
  const { specPointerService, referenceResolverService } = openapiModule;
  const modelNamingService = new ModelNamingService();
  const schemaDiagnosticService = new SchemaDiagnosticService(specPointerService);
  const targetAttributeService = new TargetAttributeService();
  const carriedServices = createCarriedServices(
    specPointerService,
    referenceResolverService,
    schemaDiagnosticService,
  );
  const readers = createSchemaReaders(
    schemaDiagnosticService,
    targetAttributeService,
    modelNamingService,
    referenceResolverService,
  );
  const { schemaExtensionService, namingOverrideExtensionService, propertyExtensionService } =
    readers;
  const normalizerService = new NormalizerService({
    ...readers,
    schemaDiagnosticService,
    modelNamingService,
    editionService: configModule.editionService,
    specPointerService,
    referenceResolverService,
  });
  const walkServices = createWalkServices(openapiModule, schemaDiagnosticService);
  const typeReferenceService = createTypeReferenceService(
    {
      ...readers,
      ...walkServices,
      schemaDiagnosticService,
      normalizerService,
      referenceResolverService,
    },
    propertyExtensionService,
  );
  return {
    ...carriedServices,
    specPointerService,
    modelNamingService,
    schemaDiagnosticService,
    normalizerService,
    typeReferenceService,
    targetAttributeService,
    propertyExtensionService,
    schemaExtensionService,
    namingOverrideExtensionService,
    nestedTypeNamingService: new NestedTypeNamingService(modelNamingService),
    unionModelService: readers.unionModelService,
    ...createEncodingServices(
      { ...carriedServices, schemaDiagnosticService, typeReferenceService, targetAttributeService },
      walkServices.uploadSchemaWalkService,
      specPointerService,
    ),
  };
}

/**
 * Builds the services that walk a schema's `$ref` chains: the reference walk the type builder steps
 * through, and the upload walk that looks for files in a multipart body (F15).
 *
 * @param openapiModule - the openapi services: the reference resolver, which resolves each `$ref`
 *   hop, and the pointer service, which writes the pointer of each child schema walked.
 * @param schemaDiagnosticService - reports a dangling hop or a loop, and turns a `$ref` into a pointer.
 * @returns both walks, the upload walk built on the reference walk.
 */
function createWalkServices(
  openapiModule: IOpenapiModule,
  schemaDiagnosticService: SchemaDiagnosticService,
): Pick<ITypeReferenceParts, 'schemaReferenceWalkService' | 'uploadSchemaWalkService'> {
  const { specPointerService, referenceResolverService } = openapiModule;
  const schemaReferenceWalkService = new SchemaReferenceWalkService(
    referenceResolverService,
    schemaDiagnosticService,
    specPointerService,
  );
  return {
    schemaReferenceWalkService,
    uploadSchemaWalkService: new UploadSchemaWalkService(
      schemaReferenceWalkService,
      schemaDiagnosticService,
      specPointerService,
    ),
  };
}

/**
 * Builds the services that read how a request and its response travel: each query parameter's
 * encoding (F19), each body's media type, encoding and kind (F15), and how a method streams and the
 * handlers its events go through (F14).
 *
 * @param sharedParts - the schema findings, the type reference, the target attributes and the key
 *   paths the streaming findings name.
 * @param uploadSchemaWalkService - walks a multipart body's schemas for a file.
 * @param specPointerService - writes the pointer each body finding sits at.
 * @returns the parameter-serialisation, media-type-choice and streaming services.
 */
function createEncodingServices(
  sharedParts: Pick<
    ISdkModelSharedServices,
    'schemaDiagnosticService' | 'typeReferenceService' | 'targetAttributeService' | 'keyPathService'
  >,
  uploadSchemaWalkService: UploadSchemaWalkService,
  specPointerService: SpecPointerService,
): Pick<
  ISdkModelSharedServices,
  | 'parameterSerialisationService'
  | 'mediaTypeChoiceService'
  | 'streamingModelService'
  | 'streamingHandlerService'
> {
  const { schemaDiagnosticService, typeReferenceService, targetAttributeService, keyPathService } =
    sharedParts;
  return {
    parameterSerialisationService: new ParameterSerialisationService(
      schemaDiagnosticService,
      typeReferenceService,
    ),
    mediaTypeChoiceService: new MediaTypeChoiceService(
      targetAttributeService,
      schemaDiagnosticService,
      specPointerService,
      uploadSchemaWalkService,
    ),
    streamingModelService: new StreamingModelService(
      typeReferenceService,
      keyPathService,
      specPointerService,
      targetAttributeService,
    ),
    streamingHandlerService: new StreamingHandlerService(keyPathService),
  };
}

/**
 * Builds the services that read what the SDK model carries from the spec and the config: the key
 * paths findings name, the security schemes and root list, the carried extensions, and the timeouts
 * (F12).
 *
 * @param specPointerService - writes and locates JSON pointers.
 * @param referenceResolverService - follows a security scheme written as a `$ref`.
 * @param schemaDiagnosticService - records findings at their spec pointer.
 * @returns the key-path, security-source, carried-extension and duration services.
 */
function createCarriedServices(
  specPointerService: SpecPointerService,
  referenceResolverService: ReferenceResolverService,
  schemaDiagnosticService: SchemaDiagnosticService,
): Pick<
  ISdkModelSharedServices,
  'keyPathService' | 'securitySchemeSourceService' | 'carriedExtensionService' | 'durationService'
> {
  const keyPathService = new KeyPathService();
  const securitySchemeSourceService = new SecuritySchemeSourceService(
    specPointerService,
    keyPathService,
    schemaDiagnosticService,
    new SecuritySchemeCheckService(referenceResolverService),
  );
  return {
    keyPathService,
    securitySchemeSourceService,
    carriedExtensionService: new CarriedExtensionService(
      specPointerService,
      schemaDiagnosticService,
      securitySchemeSourceService,
    ),
    durationService: new DurationService(keyPathService),
  };
}

/**
 * Builds the type-reference service with the readers of each kind of type it resolves.
 *
 * @param sharedParts - the services the type reference and the readers it builds both use.
 * @param propertyExtensionService - reads an object's property extensions.
 * @returns the type-reference service.
 */
function createTypeReferenceService(
  sharedParts: Pick<
    ITypeReferenceParts,
    | 'schemaDiagnosticService'
    | 'schemaExtensionService'
    | 'namingOverrideExtensionService'
    | 'unionModelService'
    | 'normalizerService'
    | 'referenceResolverService'
    | 'schemaReferenceWalkService'
    | 'uploadSchemaWalkService'
  >,
  propertyExtensionService: PropertyExtensionService,
): TypeReferenceService {
  const { schemaDiagnosticService, normalizerService, referenceResolverService } = sharedParts;
  const objectConstraintService = new ObjectConstraintService(referenceResolverService);
  return new TypeReferenceService({
    ...sharedParts,
    enumModelService: new EnumModelService(schemaDiagnosticService),
    objectModelService: new ObjectModelService(
      schemaDiagnosticService,
      normalizerService,
      propertyExtensionService,
      objectConstraintService,
    ),
    primitiveModelService: new PrimitiveModelService(schemaDiagnosticService),
    objectConstraintService,
  });
}

/**
 * Builds the services that read a schema's extensions.
 *
 * @param schemaDiagnosticService - raises the findings located in the spec, once per pointer.
 * @param targetAttributeService - resolves the targets a schema is excluded from.
 * @param modelNamingService - names union variants.
 * @param referenceResolverService - looks up the component schema a use `$ref`s.
 * @returns the schema, union and property readers.
 */
function createSchemaReaders(
  schemaDiagnosticService: SchemaDiagnosticService,
  targetAttributeService: TargetAttributeService,
  modelNamingService: ModelNamingService,
  referenceResolverService: ReferenceResolverService,
): ISchemaReaderServices {
  const namingOverrideExtensionService = new NamingOverrideExtensionService(
    schemaDiagnosticService,
  );
  const schemaExtensionService = new SchemaExtensionService(
    schemaDiagnosticService,
    targetAttributeService,
    namingOverrideExtensionService,
    referenceResolverService,
  );
  return {
    schemaExtensionService,
    namingOverrideExtensionService,
    unionModelService: new UnionModelService(
      modelNamingService,
      schemaDiagnosticService,
      schemaExtensionService,
      namingOverrideExtensionService,
    ),
    propertyExtensionService: new PropertyExtensionService(
      schemaDiagnosticService,
      schemaExtensionService,
    ),
  };
}
