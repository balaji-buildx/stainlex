import type { IMergeGrammarSource } from '../interfaces/i-merge-grammar-source.js';
import { PythonMergeGrammar } from '../services/python.merge-grammar.js';
import { TypeScriptMergeGrammar } from '../services/typescript.merge-grammar.js';

/**
 * The grammars the AST merge settles conflicts with (F37, M6 tasks 561–563), one line each. A file
 * whose extension none covers goes to the conflict review. Go is not listed: its files are settled a
 * package at a time by `ConflictResolutionService` through task 563's Go merge, with gofmt and the
 * build checks.
 */
export const mergeGrammarSources: readonly IMergeGrammarSource[] = [
  TypeScriptMergeGrammar.source,
  PythonMergeGrammar.source,
];
