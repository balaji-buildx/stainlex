/**
 * The keywords of the Go language (The Go Programming Language Specification, "Keywords"), which no
 * identifier, a package name included, may be.
 */
export const goKeywords: readonly string[] = [
  'break',
  'case',
  'chan',
  'const',
  'continue',
  'default',
  'defer',
  'else',
  'fallthrough',
  'for',
  'func',
  'go',
  'goto',
  'if',
  'import',
  'interface',
  'map',
  'package',
  'range',
  'return',
  'select',
  'struct',
  'switch',
  'type',
  'var',
];

/**
 * A package name the skeleton writes: lower-case letters, digits and underscores, not starting with a
 * digit, as the observed SDKs' package names are (`hypeman`, `anthropic`; go-output-observed-v1).
 */
export const goPackageNamePattern = /^[a-z_][a-z0-9_]*$/;

/**
 * A client name the writer writes (`options.client_name`, M5b task 460): an exported ASCII Go
 * identifier, as the struct and its `New<Name>` constructor must be exported to be used. Whether
 * Stainless accepts or rewrites any other name is UNCONFIRMED, so any other is refused.
 */
export const goClientNamePattern = /^[A-Z][A-Za-z0-9_]*$/;
