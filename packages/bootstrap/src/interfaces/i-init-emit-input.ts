import type { IAssistProvider } from '../ports/assist-provider.port.js';
import type { IAuthGuess } from './i-auth-guess.js';
import type { IMethodGuess } from './i-method-guess.js';
import type { IModelGuess } from './i-model-guess.js';
import type { IPaginationGuess } from './i-pagination-guess.js';
import type { IWalkedOperation } from './i-walked-operation.js';

/**
 * Everything the emitter turns into a config: the guesses, and the optional assist providers.
 */
export interface IInitEmitInput {
  /** The `organization.name` to write: the `--org` value, or the spec's `info.title`. */
  organizationName: string;
  /** The named resource tree. */
  methods: IMethodGuess;
  /** The models, per resource and shared. */
  models: IModelGuess;
  /** The pagination schemes and the lists that fit none. */
  pagination: IPaginationGuess;
  /** The client options, environments and editions. */
  auth: IAuthGuess;
  /**
   * The operations whose only response is `default` (`IResourceGuess.unspecifiedOperations`), which
   * the emitter lists in `unspecified_endpoints`.
   */
  unspecifiedOperations: readonly IWalkedOperation[];
  /** The registered assist providers; none by default, and then none is called. */
  assistProviders: readonly IAssistProvider[];
}
