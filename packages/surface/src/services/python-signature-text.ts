import { PythonParameterConvention } from '../enums/python-parameter-convention.enum.js';
import type { IPythonParameter } from '../interfaces/i-python-parameter.js';
import type { IPythonSignature } from '../interfaces/i-python-signature.js';
import type { IPythonTextScanState } from '../interfaces/i-python-text-scan-state.js';

const openers = '([{';
const closers = ')]}';
const quotes = `"'`;
const backslash = String.fromCharCode(92);
const defaultSuffix = ' = ...';
const asyncPrefix = 'async ';

/**
 * Moves a scan past one character, keeping count of open brackets and of the string it is inside.
 *
 * @param state - the scan's state, updated in place.
 * @param char - the character just read.
 */
function advance(state: IPythonTextScanState, char: string): void {
  if (state.openQuote === '') {
    state.openQuote = quotes.includes(char) ? char : '';
    state.depth += openers.includes(char) ? 1 : 0;
    state.depth -= closers.includes(char) ? 1 : 0;
  } else if (state.isEscaped) {
    state.isEscaped = false;
  } else if (char === backslash) {
    state.isEscaped = true;
  } else if (char === state.openQuote) {
    state.openQuote = '';
  }
}

/**
 * Splits type text at a separator that sits outside every bracket and string, so the commas of
 * `Dict[str, int]` and the bar of `Literal["a | b"]` stay inside their part.
 *
 * @param text - the type or signature text.
 * @param separator - what separates the parts, with its spaces (`, `, ` | `, ` & `, ` -> `).
 * @returns the parts; one part for text with no such separator, none for empty text.
 */
export function splitTopLevel(text: string, separator: string): string[] {
  const state: IPythonTextScanState = { depth: 0, openQuote: '', isEscaped: false };
  const parts: string[] = [];
  let partStart = 0;
  for (let index = 0; index < text.length; index += 1) {
    const isSeparator =
      state.depth === 0 && state.openQuote === '' && text.startsWith(separator, index);
    if (isSeparator) {
      parts.push(text.slice(partStart, index));
      partStart = index + separator.length;
      index = partStart - 1;
    } else {
      advance(state, text.charAt(index));
    }
  }
  return text === '' ? [] : [...parts, text.slice(partStart)];
}

/**
 * Reads one parameter entry (`name: type = ...`, `*args: str`), not a marker.
 *
 * @param entry - the entry's text.
 * @param convention - how the entries around it say it is passed.
 * @param positionalIndex - its place among the positional parameters, `-1` for one with none.
 * @returns the parameter.
 */
function parseParameter(
  entry: string,
  convention: PythonParameterConvention,
  positionalIndex: number,
): IPythonParameter {
  const hasDefault = entry.endsWith(defaultSuffix);
  const declaration = hasDefault ? entry.slice(0, -defaultSuffix.length) : entry;
  const colon = declaration.indexOf(':');
  const name = (colon < 0 ? declaration : declaration.slice(0, colon)).replace(/^\*+/, '');
  return {
    name,
    convention,
    typeText: colon < 0 ? '' : declaration.slice(colon + 1).trim(),
    hasDefault,
    positionalIndex,
  };
}

/**
 * Reads a signature's parameters, telling a keyword-only one from one that also takes a position by
 * the `*` marker and a positional-only one by the `/` marker: the markers are the only place the
 * neutral model keeps that difference.
 *
 * @param parameterText - the text between the signature's parentheses.
 * @returns the parameters, markers left out.
 */
function parseParameters(parameterText: string): IPythonParameter[] {
  const entries = splitTopLevel(parameterText, ', ');
  const slashIndex = entries.indexOf('/');
  const parameters: IPythonParameter[] = [];
  let positionalCount = 0;
  let isKeywordOnly = false;
  entries.forEach((entry, index) => {
    if (entry === '/') {
      return;
    }
    if (entry === '*') {
      isKeywordOnly = true;
    } else if (entry.startsWith('**')) {
      parameters.push(parseParameter(entry, PythonParameterConvention.variadicKeyword, -1));
    } else if (entry.startsWith('*')) {
      isKeywordOnly = true;
      parameters.push(parseParameter(entry, PythonParameterConvention.variadicPositional, -1));
    } else if (isKeywordOnly) {
      parameters.push(parseParameter(entry, PythonParameterConvention.keywordOnly, -1));
    } else {
      const convention =
        index < slashIndex
          ? PythonParameterConvention.positionalOnly
          : PythonParameterConvention.standard;
      parameters.push(parseParameter(entry, convention, positionalCount));
      positionalCount += 1;
    }
  });
  return parameters;
}

/**
 * Reads one signature from its type text, `async (a: int, /, *, b: str = ...) -> str`.
 *
 * @param signatureText - the text of one signature (one overload, or a callable with one signature).
 * @returns the signature.
 */
export function parseSignature(signatureText: string): IPythonSignature {
  const isAsync = signatureText.startsWith(asyncPrefix);
  const [parameterGroup = '', ...returnParts] = splitTopLevel(
    isAsync ? signatureText.slice(asyncPrefix.length) : signatureText,
    ' -> ',
  );
  return {
    isAsync,
    parameters: parseParameters(parameterGroup.slice(1, -1)),
    returnTypeText: returnParts.join(' -> '),
  };
}

/**
 * Lists the signature texts of a callable: each overload of an overloaded one, written
 * `((...) -> R) & ((...) -> S)`, or the one text of a callable with a single signature.
 *
 * @param typeText - the callable's whole type text.
 * @param isOverloaded - whether the reader gave it no single return type.
 * @returns the texts, in declaration order.
 */
export function listSignatureTexts(typeText: string, isOverloaded: boolean): string[] {
  return isOverloaded
    ? splitTopLevel(typeText, ' & ').map((overload) => overload.slice(1, -1))
    : [typeText];
}
