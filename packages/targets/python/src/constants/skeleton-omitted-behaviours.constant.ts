import { pythonSkeletonOwner } from './python-target.constant.js';

/** The diagnostic a preview writer raises for a behaviour it does not write yet (ruling ON-25). */
export const behaviourNotWrittenCode = 'Unsupported/BehaviourNotWritten';

/**
 * The behaviours a stock Stainless Python client has that the walking skeleton leaves out whatever
 * the config, each raised as one `Unsupported/BehaviourNotWritten` Warning (ruling ON-25), so the M5
 * gate ("none on the acceptance fixtures") cannot pass while one is missing. Each is observed in
 * `wiki/03-stainless-reference/python-output-observed-v1.md` (topic 3 for the client, topic 4 for the
 * headers) or its part 2 (topic 6 for the wrappers); the docstrings are topic 5's
 * (`O types/vehicles_for_agency_list_response.py:29-32@b90fe1f`), left out by task 409 because the
 * observed line wrapping is not recorded.
 */
export const skeletonOmittedBehaviours: readonly string[] = [
  'the default Content-Type and User-Agent headers',
  'the X-Stainless platform, retry-count and read-timeout headers',
  'the async client',
  'with_options, the copy of the client with changed options',
  'the with_raw_response and with_streaming_response wrappers',
  'the base-URL environment variable',
  'the docstrings of the models, the params and their fields',
].map((behaviour) => `it does not write ${behaviour} yet (${pythonSkeletonOwner})`);
