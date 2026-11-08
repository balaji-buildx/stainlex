import { Document } from 'yaml';

import type { BenchmarkHttpVerb } from './interfaces/benchmark-http-verb.js';
import type { IBenchmarkSpec } from './interfaces/i-benchmark-spec.js';
import type { IDerivedMethod } from './interfaces/i-derived-method.js';

/** The HTTP verbs the derivation reads, in the order a path's methods are listed. */
const httpVerbs: readonly BenchmarkHttpVerb[] = ['get', 'post', 'put', 'patch', 'delete'];

/**
 * Converts a tag or an `operationId` to snake_case: camelCase words are split, and every run of
 * characters that are not letters or digits becomes one underscore.
 *
 * @param text - the tag or `operationId`.
 * @returns the snake_case name.
 * @throws Error when nothing is left, because a method or resource must have a name.
 */
export function toSnakeCase(text: string): string {
  const name = text
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  if (name === '') {
    throw new Error(`"${text}" has no letters or digits to name a resource or method with.`);
  }
  return name;
}

/**
 * Derives one method per operation, mechanically: the resource is the snake_case of the
 * operation's first tag, the method the snake_case of its `operationId`, and a name already taken
 * in the resource gets the next free number (`name_2`, `name_3`).
 *
 * @param spec - the benchmark spec.
 * @returns every method, in the spec's own path and verb order, so the same spec derives the same
 *   config.
 */
export function deriveMethods(spec: IBenchmarkSpec): IDerivedMethod[] {
  const takenNames = new Set<string>();
  const methods: IDerivedMethod[] = [];
  for (const [path, pathItem] of Object.entries(spec.paths)) {
    for (const verb of httpVerbs) {
      const operation = pathItem[verb];
      if (operation === undefined) {
        continue;
      }
      const resourceName = toSnakeCase(operation.tags[0] ?? '');
      const baseName = toSnakeCase(operation.operationId);
      let methodName = baseName;
      for (let suffix = 2; takenNames.has(`${resourceName}/${methodName}`); suffix += 1) {
        methodName = `${baseName}_${String(suffix)}`;
      }
      takenNames.add(`${resourceName}/${methodName}`);
      methods.push({ resourceName, methodName, verb, path });
    }
  }
  return methods;
}

/**
 * The spec's header credential schemes (`components.securitySchemes`), each given a
 * nullable client option of the same name. The generated test client sets the options every
 * operation's security needs (`IClientModel.testCredentialOptionNames`: here the AND pair
 * `api_email` + `api_key` and `api_token`), so nullable options clear
 * `ClientOpt/UnnecessarilyRequired` without leaving the tests credential-less (OD-4, M2c tasks 122
 * and 138; which credentials Stainless fills in its own tests is UNCONFIRMED, D38).
 */
const credentialSchemeNames: readonly string[] = ['api_token', 'api_key', 'api_email'];

/**
 * Writes the `stainless.yml` that declares the given methods, one option per credential scheme and one TypeScript target.
 *
 * @param methods - the methods to declare, grouped under their resources in first-seen order.
 * @returns the config's text.
 */
export function writeBenchmarkConfig(methods: readonly IDerivedMethod[]): string {
  const config = new Document({
    organization: { name: 'cloudflare' },
    environments: { production: 'https://api.cloudflare.com/client/v4' },
    client_settings: {
      opts: Object.fromEntries(
        credentialSchemeNames.map((name) => [
          name,
          { type: 'string', nullable: true, auth: { security_scheme: name } },
        ]),
      ),
    },
    targets: { typescript: { package_name: 'cloudflare-benchmark' } },
  });
  for (const method of methods) {
    config.setIn(
      ['resources', method.resourceName, 'methods', method.methodName],
      `${method.verb} ${method.path}`,
    );
  }
  return config.toString();
}
