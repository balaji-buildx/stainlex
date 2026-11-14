import type { ConstantFileService } from '../services/constant-file.service.js';
import type { GoClientFileService } from '../services/go-client-file.service.js';
import type { GoNamingService } from '../services/go-naming.service.js';
import type { GoRuntimeFilesService } from '../services/go-runtime-files.service.js';
import type { GoTypeService } from '../services/go-type.service.js';
import type { ParamStructService } from '../services/param-struct.service.js';
import type { ResponseStructService } from '../services/response-struct.service.js';
import type { ResponseTypeService } from '../services/response-type.service.js';
import type { UnionService } from '../services/union.service.js';

/**
 * The services `NameCollisionService` asks for the names each declaration takes: each lists the
 * names of what it writes.
 */
export interface IGoNameCollisionParts {
  /** Names the services, their constructors and the method params structs. */
  goNamingService: GoNamingService;
  /** Names the params forms. */
  goTypeService: GoTypeService;
  /** Says what each declared model is written as. */
  responseTypeService: ResponseTypeService;
  /** Lists a response struct's and an enum's names. */
  responseStructService: ResponseStructService;
  /** Lists a union's names. */
  unionService: UnionService;
  /** Lists a params struct's names. */
  paramStructService: ParamStructService;
  /** Lists the constant package's names. */
  constantFileService: ConstantFileService;
  /** Lists the root names the runtime's files declare. */
  goRuntimeFilesService: GoRuntimeFilesService;
  /** Lists the root names `aliases.go` and the client declare. */
  goClientFileService: GoClientFileService;
}
