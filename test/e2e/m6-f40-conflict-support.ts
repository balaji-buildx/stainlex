import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { replaceOnce } from '../support/replace-once.mjs';
import { git } from './m6-f40-action-support.js';

/**
 * The conflict the F40 acceptance resolves from the released action (M6 task 596, fix round 1):
 * custom code on `next`, right below a declaration that the next spec change regenerates, so git's
 * merge conflicts there and the AST merge must resolve it, which loads web-tree-sitter's runtime and
 * the TypeScript grammar from beside the bundle.
 */

/** The declaration the regeneration changes: the readme fixture's list parameters, with no field yet. */
const listParamsDeclaration = 'export interface CardListParams extends CursorIDPageParams {}\n';

/** The custom declaration a person adds on `next`, on the line right below it. */
export const customDeclaration = 'export interface CustomCardFilter {\n  favourite: boolean;\n}\n';

/**
 * Commits the custom declaration on `next` in the TypeScript output path's clone and pushes it, then
 * checks out the branch the clone had, as a person's earlier push to the SDK repository leaves it.
 *
 * @param api - the API repository, whose `out/typescript` is the clone.
 */
export function addCustomCodeOnNext(api: string): void {
  const clone = join(api, 'out', 'typescript');
  const checkedOut = git(clone, ['symbolic-ref', '--short', 'HEAD']);
  git(clone, ['checkout', '--quiet', 'next']);
  const cards = join(clone, 'src', 'resources', 'cards.ts');
  writeFileSync(
    cards,
    replaceOnce(
      readFileSync(cards, 'utf8'),
      listParamsDeclaration,
      `${listParamsDeclaration}${customDeclaration}`,
    ),
  );
  git(clone, ['commit', '--quiet', '--all', '-m', 'custom: a card filter']);
  git(clone, ['push', '--quiet', 'origin', 'next']);
  git(clone, ['checkout', '--quiet', checkedOut]);
}

/**
 * Commits, on `main`, a spec change that gives the list method a `tag` query parameter, which adds a
 * field to the list parameters' declaration.
 *
 * @param api - the API repository, with `main` checked out.
 */
export function commitTagParameter(api: string): void {
  const spec = join(api, 'openapi.yml');
  const parameter = '        - { name: starting_after, in: query, schema: { type: string } }\n';
  writeFileSync(
    spec,
    replaceOnce(
      readFileSync(spec, 'utf8'),
      parameter,
      `${parameter}        - { name: tag, in: query, schema: { type: string } }\n`,
    ),
  );
  git(api, ['commit', '--quiet', '--all', '-m', 'Add a tag filter to cards.list']);
}
