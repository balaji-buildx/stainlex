import { describe, expect, it } from 'vitest';

import { renderClassDocstring, renderFieldDocstring } from './python-docstring.constant.js';

// Each expected docstring is the pinned SDK's own, unindented (A = anthropic-sdk-python @40155da,
// I = isaacus-python @12b6674, O = OneBusAway python-sdk @b90fe1f); the input is its spec text.
describe('renderFieldDocstring', () => {
  it('writes 79 characters on one line (O types/vehicles_for_agency_list_response.py:91)', () => {
    expect(
      renderFieldDocstring(
        'Deviation from the schedule in seconds (positive for late, negative for early).',
      ),
    ).toEqual([
      '"""Deviation from the schedule in seconds (positive for late, negative for early)."""',
    ]);
  });

  it('writes 80 characters on three lines (I types/extractions/qa/answer_extraction_response.py:30-32)', () => {
    expect(
      renderFieldDocstring(
        'A score between `0` and `1`, inclusive, representing the strength of the answer.',
      ),
    ).toEqual([
      '"""',
      'A score between `0` and `1`, inclusive, representing the strength of the answer.',
      '"""',
    ]);
  });

  it('wraps at 80 columns (O types/vehicles_for_agency_list_response.py:64-67)', () => {
    expect(
      renderFieldDocstring(
        'Last known distance along the trip received in real-time from the transit vehicle.',
      ),
    ).toEqual([
      '"""',
      'Last known distance along the trip received in real-time from the transit',
      'vehicle.',
      '"""',
    ]);
  });

  it('opens with a first paragraph that fits, the rest a blank line apart (I types/reranking_create_params.py:21-27)', () => {
    expect(
      renderFieldDocstring(
        'The query to evaluate the relevance of the texts to.\n\nThe query must contain at least one non-whitespace character.\n\nUnlike the texts being reranked, the query cannot be so long that it exceeds the maximum input length of the reranker.',
      ),
    ).toEqual([
      '"""The query to evaluate the relevance of the texts to.',
      '',
      'The query must contain at least one non-whitespace character.',
      '',
      'Unlike the texts being reranked, the query cannot be so long that it exceeds the',
      'maximum input length of the reranker.',
      '"""',
    ]);
  });

  it('opens alone when the first paragraph wraps, and never splits a link (I types/reranking_create_params.py:41-49)', () => {
    expect(
      renderFieldDocstring(
        'Whether the query should be interpreted as an [Isaacus Query Language (IQL)](https://docs.isaacus.com/iql) query, which is not the case by default.\n\n\nIf you allow untrusted users to construct their own queries, think carefully before enabling IQL since queries can be crafted to consume an excessively large amount of tokens.',
      ),
    ).toEqual([
      '"""',
      'Whether the query should be interpreted as an',
      '[Isaacus Query Language (IQL)](https://docs.isaacus.com/iql) query, which is not',
      'the case by default.',
      '',
      'If you allow untrusted users to construct their own queries, think carefully',
      'before enabling IQL since queries can be crafted to consume an excessively large',
      'amount of tokens.',
      '"""',
    ]);
  });

  it('splits off a first sentence that fits the opening line (O types/trip_for_vehicle_retrieve_params.py:26-30)', () => {
    expect(
      renderFieldDocstring(
        'Determines whether full <trip/> element is included in the <references/> section. Defaults to false.',
      ),
    ).toEqual([
      '"""Determines whether full <trip/> element is included in the <references/>',
      'section.',
      '',
      'Defaults to false.',
      '"""',
    ]);
  });

  it('keeps a first sentence of 88 characters in its paragraph (O types/trip_for_vehicle_retrieve_params.py:20-23)', () => {
    expect(
      renderFieldDocstring(
        'Determines whether the full <status/> element is included in the <tripDetails/> section. Defaults to true.',
      ),
    ).toEqual([
      '"""',
      'Determines whether the full <status/> element is included in the <tripDetails/>',
      'section. Defaults to true.',
      '"""',
    ]);
  });

  it('never starts a line with a numbered-item word (I types/ilgs/v1/segment.py:86-91)', () => {
    expect(
      renderFieldDocstring(
        "The addressable 'type' of the segment within the document's referential scheme and hierarchy, whether defined explicitly (e.g., by headings, such as 'Section 2. Definitions'), implicitly (e.g., by way of reference, such as 'as defined in Section 2'), or by convention (e.g., [42] in a judgment often denotes a `paragraph`, independent provisions in statute are often `section`s, etc.). If the type is not known or not applicable, it will be set to `null`.",
      ),
    ).toEqual([
      '"""',
      "The addressable 'type' of the segment within the document's referential scheme",
      'and hierarchy, whether defined explicitly (e.g., by headings, such as',
      "'Section 2. Definitions'), implicitly (e.g., by way of reference, such as 'as",
      "defined in Section 2'), or by convention (e.g., [42] in a judgment often denotes",
      'a `paragraph`, independent provisions in statute are often `section`s, etc.). If',
      'the type is not known or not applicable, it will be set to `null`.',
      '"""',
    ]);
  });

  it('collapses a paragraph whitespace, a table included (I types/ilgs/v1/person.py:102-103)', () => {
    expect(
      renderFieldDocstring(
        'The role.\n\nThe following roles are supported:\n|    |    |\n| `a`  | A party. |',
      ),
    ).toEqual([
      '"""The role.',
      '',
      'The following roles are supported: | | | | `a` | A party. |',
      '"""',
    ]);
  });

  it('writes list items under a hanging indent (A types/message_create_params.py:214-220)', () => {
    expect(
      renderFieldDocstring(
        'Definitions.\n\nEach tool definition includes:\n\n- `name`: Name of the tool.\n- `description`: Optional, but strongly-recommended description of the tool.\n- `input_schema`: [JSON schema](https://json-schema.org/draft/2020-12) for the tool `input` shape that the model will produce in `tool_use` output content blocks.',
      ),
    ).toEqual([
      '"""Definitions.',
      '',
      'Each tool definition includes:',
      '',
      '- `name`: Name of the tool.',
      '- `description`: Optional, but strongly-recommended description of the tool.',
      '- `input_schema`: [JSON schema](https://json-schema.org/draft/2020-12) for the',
      '  tool `input` shape that the model will produce in `tool_use` output content',
      '  blocks.',
      '"""',
    ]);
  });

  it('keeps a fenced block line for line, and a backslash as written (A types/completion_create_params.py:42-50)', () => {
    expect(
      renderFieldDocstring(
        'The prompt.\n\nFor example:\n\n```\n"\\n\\nHuman: {userQuestion}\\n\\nAssistant:"\n```',
      ),
    ).toEqual([
      '"""The prompt.',
      '',
      'For example:',
      '',
      '```',
      '"\\n\\nHuman: {userQuestion}\\n\\nAssistant:"',
      '```',
      '"""',
    ]);
  });

  it('escapes text that would close the docstring (UNCONFIRMED: no pinned docstring holds it)', () => {
    expect(renderFieldDocstring('Ends in a quote "x"')).toEqual(['"""Ends in a quote "x\\""""']);
    expect(renderFieldDocstring('Ends in a backslash \\')).toEqual([
      '"""Ends in a backslash \\\\"""',
    ]);
    expect(renderFieldDocstring('Holds """ inside.')).toEqual(['"""Holds \\"\\"" inside."""']);
  });

  it('keeps a backslash that starts a Python escape and doubles one that starts none, \\N always (UNCONFIRMED)', () => {
    expect(renderFieldDocstring('Kept: \\n \\t \\\\ \\" \\x41 \\u00e9.')).toEqual([
      '"""Kept: \\n \\t \\\\ \\" \\x41 \\u00e9."""',
    ]);
    expect(renderFieldDocstring('Doubled: C:\\Users\\x1 \\d+ \\u12 \\N \\N{BULLET}.')).toEqual([
      '"""Doubled: C:\\\\Users\\\\x1 \\\\d+ \\\\u12 \\\\N \\\\N{BULLET}."""',
    ]);
  });

  it('escapes the review strings in one pass: quote runs, an escaped quote before a run, parity before a last quote, \\N names', () => {
    expect(renderFieldDocstring('Four """" quotes.')).toEqual(['"""Four \\"\\"\\"" quotes."""']);
    expect(renderFieldDocstring('Five """"" quotes.')).toEqual([
      '"""Five \\"\\"\\"\\"" quotes."""',
    ]);
    expect(renderFieldDocstring('Escaped \\""" run.')).toEqual(['"""Escaped \\"\\"" run."""']);
    expect(renderFieldDocstring('Ends with escaped backslash then quote \\\\"')).toEqual([
      '"""Ends with escaped backslash then quote \\\\\\""""',
    ]);
    expect(renderFieldDocstring('Bad name \\N{NOT A REAL NAME}')).toEqual([
      '"""Bad name \\\\N{NOT A REAL NAME}"""',
    ]);
  });

  it('writes nothing for no description or a blank one', () => {
    expect(renderFieldDocstring(null)).toEqual([]);
    expect(renderFieldDocstring(' \n ')).toEqual([]);
  });
});

describe('renderClassDocstring', () => {
  it('never wraps a class docstring (I types/extractions/qa/answer_extraction_response.py:60-62)', () => {
    expect(
      renderClassDocstring(
        'Statistics about the usage of resources in the process of extracting answers from the texts.',
      ),
    ).toEqual([
      '"""',
      'Statistics about the usage of resources in the process of extracting answers from the texts.',
      '"""',
    ]);
  });

  it('writes 79 characters on one line (I types/embedding_response.py:22)', () => {
    expect(
      renderClassDocstring(
        'Statistics about the usage of resources in the process of embedding the inputs.',
      ),
    ).toEqual([
      '"""Statistics about the usage of resources in the process of embedding the inputs."""',
    ]);
  });

  it('keeps a paragraph line for line, with a short first paragraph on the opening line (I types/ilgs/v1/span.py:9-12)', () => {
    expect(
      renderClassDocstring(
        'A zero-based, half-open span into the Unicode code point space of input text.\n\nAll spans are globally laminar.\nSpans of the exact same type will never be duplicated.',
      ),
    ).toEqual([
      '"""A zero-based, half-open span into the Unicode code point space of input text.',
      '',
      'All spans are globally laminar.',
      'Spans of the exact same type will never be duplicated.',
      '"""',
    ]);
  });

  it('opens alone when the first paragraph is long (I types/ilgs/v1/date.py:13-17)', () => {
    const long = `A date identified in a document belonging to one of the following types: ${'`creation`, '.repeat(9)}or \`death\`.`;
    expect(renderClassDocstring(`${long}\n\nOnly Gregorian dates.`)).toEqual([
      '"""',
      long,
      '',
      'Only Gregorian dates.',
      '"""',
    ]);
  });
});
