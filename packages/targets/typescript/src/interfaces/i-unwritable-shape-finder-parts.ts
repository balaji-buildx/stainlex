import type { ClientClassService } from '../services/client-class.service.js';
import type { ResourceLayoutService } from '../services/resource-layout.service.js';
import type { ResourceMethodService } from '../services/resource-method.service.js';
import type { ResourceTypeDeclarationService } from '../services/resource-type-declaration.service.js';
import type { TypeDeclarationService } from '../services/type-declaration.service.js';

/**
 * The writers whose checks the unwritable-shape finder runs, one per part of the SDK.
 *
 * @remarks
 * Grouped because they travel together and the finder's constructor would otherwise pass the
 * parameter cap. Each check lives beside the code that writes the shape it checks.
 */
export interface IUnwritableShapeFinderParts {
  /** Lists what the client cannot be written with. */
  clientClassService: ClientClassService;
  /** Lists the written resources and what the layout cannot write. */
  resourceLayoutService: ResourceLayoutService;
  /** Lists what a method cannot be written with. */
  resourceMethodService: ResourceMethodService;
  /** Lists the models a written type uses that TypeScript leaves out. */
  resourceTypeDeclarationService: ResourceTypeDeclarationService;
  /** Lists what a type, an object or a namespace of nested types cannot hold. */
  typeDeclarationService: TypeDeclarationService;
}
