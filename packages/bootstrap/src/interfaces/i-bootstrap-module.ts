import type { AuthGuessService } from '../services/auth-guess.service.js';
import type { InitYamlEmitterService } from '../services/init-yaml-emitter.service.js';
import type { MethodGuessService } from '../services/method-guess.service.js';
import type { ModelGuessService } from '../services/model-guess.service.js';
import type { PaginationGuessService } from '../services/pagination-guess.service.js';
import type { ResourceGuessService } from '../services/resource-guess.service.js';
import type { SpecWalkService } from '../services/spec-walk.service.js';

/**
 * The services the bootstrap package wires up, handed to the composition root.
 */
export interface IBootstrapModule {
  /** Lists a spec's operations and component schemas in `init`'s deterministic order. */
  specWalkService: SpecWalkService;
  /** Groups the walked operations into the resource tree `init` proposes. */
  resourceGuessService: ResourceGuessService;
  /** Proposes the client options, environments and editions of the first config. */
  authGuessService: AuthGuessService;
  /** Writes the proposed config as YAML, a rule comment above each guessed block. */
  initYamlEmitterService: InitYamlEmitterService;
  /** Names the methods of the guessed resource tree and raises `Name/Collision`. */
  methodGuessService: MethodGuessService;
  /** Chooses the models, and the `$shared` models, of the guessed resources. */
  modelGuessService: ModelGuessService;
  /** Matches each resource's `list` methods to the pagination schemes `init` proposes. */
  paginationGuessService: PaginationGuessService;
}
