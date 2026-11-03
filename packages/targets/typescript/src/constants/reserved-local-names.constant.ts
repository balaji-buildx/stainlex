/**
 * The names a method's own code already uses for its locals: the argument names of the params
 * object, the options and the request pieces a params object is split into.
 */
export const methodLocalNames: readonly string[] = ['params', 'options', 'body', 'query'];

/**
 * The names no local can take: the JavaScript and TypeScript reserved words, the strict-mode ones
 * and the names a method's own code uses (`methodLocalNames`). A params field whose local name is
 * one of these cannot be destructured from the params object (F21).
 */
export const reservedLocalNames: ReadonlySet<string> = new Set([
  'arguments',
  'await',
  'break',
  'case',
  'catch',
  'class',
  'const',
  'continue',
  'debugger',
  'default',
  'delete',
  'do',
  'else',
  'enum',
  'eval',
  'export',
  'extends',
  'false',
  'finally',
  'for',
  'function',
  'if',
  'implements',
  'import',
  'in',
  'instanceof',
  'interface',
  'let',
  'new',
  'null',
  'package',
  'private',
  'protected',
  'public',
  'return',
  'static',
  'super',
  'switch',
  'this',
  'throw',
  'true',
  'try',
  'typeof',
  'var',
  'void',
  'while',
  'with',
  'yield',
  ...methodLocalNames,
]);
