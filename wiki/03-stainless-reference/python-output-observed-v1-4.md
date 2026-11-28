---
title: Python output observed in public Stainless SDKs (v1, part 4, M5 evidence)
sources:
  - https://github.com/openai/openai-python/tree/5e36cd326fa2ebe00260386e7a27fe1c8c02d4fd
  - https://github.com/anthropics/anthropic-sdk-python/tree/40155dac9afd9a8ae5d2bb70e1269a2c2671026e
  - https://github.com/isaacus-dev/isaacus-python/tree/12b6674c5e050a83614c4f50fd0a6f848747aa94
  - https://github.com/OneBusAway/python-sdk/tree/b90fe1f15304f94c8af9ef80c489d118039b48c4
retrieved: 2026-11-28
---

# Python output observed (v1, part 4: M5 evidence)

This page continues [part 3](python-output-observed-v1-3.md), whose conventions and evidence letters apply (A =
anthropic-sdk-python `@40155da`, P = openai-python v2.53.0 `@5e36cd3`). It records the forms M5 task 480 writes, the docstring layout of task 432, and the method docstrings of task 432-M.

## An alias with classes, and an object with properties and a map (task 480, 2026-11-22)

Read from the pinned cache. The two P files are newly pinned in `test/reference/openai-python-2.53.0/reference.json`;
their content at `5e36cd3` matches the 2.54.0 copies line for line below the banner.

- A model whose union holds inline objects puts the objects' classes in its own module, before the alias. `__all__`
  lists the alias first, then the classes. The model side keeps the discriminated form
  (`P types/realtime/realtime_audio_formats.py:9-36@5e36cd3`). The params twin is the same, with `TypedDict` classes and
  a plain `Union` (`P types/realtime/realtime_audio_formats_param.py:8-35@5e36cd3`). A aliases declared models only
  (`A types/content_block.py:20-38@40155da`).
- In a params twin, an object with properties and extra keys is three statements before the class that holds it:
  - a `<Name>Typed` `TypedDict`;
  - `set_pydantic_config(<Name>Typed, {"extra": "allow"})`;
  - `<Name>: TypeAlias = Union[<Name>Typed, Dict[str, object]]`.

  The field names the alias. `__all__` lists the alias and leaves out the `Typed` class
  (`A types/tool_param.py:9,12-34@40155da`). `A types/beta/beta_tool_param.py:11-30@40155da` shows the `Typed` class,
  the alias and `__all__` the same way, but has no `set_pydantic_config` line, though the pinned spec gives both the
  same schema. When Stainless writes that line is therefore UNCONFIRMED. No pinned SDK has a `Typed` model class.

## The model and params docstring layout (task 432, 2026-11-28)

Read from the pinned caches (A, I = isaacus-python `@12b6674`, O = OneBusAway python-sdk `@b90fe1f`). Every docstring
below sits at four spaces, in a `types/` module. The text is the schema's `description`; what is recorded is the layout.
Checked by rendering each spec description with the rules and comparing the result with the cache: all 178 class and
field docstrings of I's `types/` from I's hash-verified spec, all 476 of O's from its cached spec, and 779 of A's 796
from A's cached spec. The other 17 of A's hold text the cached spec does not, most of them JSON that A reformats inside a
fence (`A types/beta/beta_message.py:39-63`). O's and A's specs cannot be tied to their SHAs, so their agreement
corroborates the rules and does not pin them.

**Where.**
- A field's docstring is on the lines after the field (`O types/vehicles_for_agency_list_response.py:31-35`).
- A class's docstring is its first statement, followed by a blank line (`:28-31`). That holds for a model, an inline
  object's class, the `…Typed` class of an object with a map (`A types/tool_param.py:15-19`) and a model's params twin
  (`A types/direct_caller.py:11`, `direct_caller_param.py:11`).
- A method's params class has none (`I types/reranking_create_params.py:13`), and neither has a page's field
  (`A pagination.py:13-17`).
- A streaming split's discriminator field carries its docstring in both classes (`A types/message_create_params.py:317-330`).
- A `TypeAlias` model has none, though its schema has a description (`A types/model.py:8`, `types/tool_choice_param.py:15`).
- A field typed by a reference to a schema that is not a declared model carries the referenced schema's description, as
  does that schema's class (`O types/vehicles_for_agency_list_response.py:49,172`).

**One line or three.** A single paragraph of up to 79 characters is `"""…"""` (`A types/model_capabilities.py:37`,
`I types/embedding_response.py:22`). At 80 characters it takes three lines: `"""`, the text and `"""`
(`I types/extractions/qa/answer_extraction_response.py:30-32`).

**Field docstrings.**
- **Paragraphs.** Blocks are split at blank lines and written one blank line apart. Inside a paragraph every run of
  whitespace becomes one space, and a table is reflowed as prose with the rest (`I types/ilgs/v1/person.py:102-103`).
- **Wrapping.** Lines are filled greedily to 80 characters after the indent (`O types/vehicles_for_agency_list_response.py:63-67`).
  A word longer than that overflows its own line (`A types/thinking_config_enabled_param.py:20-22`). A Markdown link is
  never split (`I types/reranking_create_params.py:42-44`). A word such as `2.` never starts a line: the word before it
  moves down with it (`I types/ilgs/v1/segment.py:87-88`).
- **The opening line.** The first paragraph sits on the opening `"""` line when it is at most 81 characters and more
  blocks follow (`I types/reranking_create_params.py:21-27`; 81 at `O types/trip_for_vehicle_retrieve_params.py:26`).
  Otherwise the opening `"""` stands alone (82 at `I types/ilgs/v1/document.py:113-119`). The closing `"""` always has a line
  of its own.
- **The summary.** A first paragraph of more than 79 characters has its first sentence (up to `. `) split off as a
  paragraph of its own when the sentence is at most 81 characters (`O types/trip_for_vehicle_retrieve_params.py:26-30`,
  `A types/messages/message_batch.py:65-71`). O splits every such sentence of 81 characters or fewer and none of 83 or
  more (`O :20-23`, 88 characters). I's spec has no case either way, so the rule rests on O and A only.
- **Lists.** A `- ` item starts its own line, wrapped under a two-space hanging indent, with no blank line between items
  (`A types/message_create_params.py:216-220`).
- **Fences.** A fenced block keeps its lines (`A types/completion_create_params.py:47-49`), but A reformats JSON inside
  one (`A types/beta/beta_message.py:39-63`).
- **Escapes.** A backslash is written as the text has it: A writes `\n` (`A types/beta/beta_message.py:74`).

**Class docstrings** keep each paragraph line for line and never wrap (`I types/extractions/qa/answer_extraction_response.py:60-62`,
92 characters; `A types/beta/beta_container_upload_block_param.py:14-17`). They use the same one-line and opening-line rules:
the first paragraph is on the opening line at 77 characters (`I types/ilgs/v1/span.py:9`) and alone at 175
(`I types/ilgs/v1/date.py:13`). No class splits off a summary.

**UNCONFIRMED.**
- The class opening-line threshold between 78 and 174 characters; stainlex uses the field's 81.
- What ends a sentence other than `. `.
- List markers other than `- `, numbered lists, headings and block quotes.
- The code formatting A applies inside a fence; stainlex keeps the fence as written.
- How `"""`, a text ending in `"`, or a backslash that starts no Python escape (`\d`, a Windows path, `\x` without
  two hex digits) is written: no pinned docstring holds one. stainlex escapes every `"` another `"` follows (and, on one
  line, a last `"`), and doubles such a backslash and every `\N`, so the module loads under `-W error`; a backslash
  that starts an escape is kept, as A keeps `\n`.
- A class with a docstring and no field.

## The method and wrapper-property docstrings (task 432-M, 2026-11-28)

Read from the pinned caches (A, I, O; P at `5e36cd3`). Each sits at eight spaces, in a `resources/` module. What stainlex
writes from these, and what stays UNCONFIRMED, is on the [F22 notes](../02-spec/f22-python-m5a.md#432-m-the-method-and-wrapper-property-docstrings-2026-11-28).

- **Text.** The operation's `description` when it has one, else its `summary`: O writes the description where the
  spec gives both (`O resources/agency.py:54-55`) and the summary where it gives only that (`O resources/block.py:54-55`).
- **Forms.** `"""config"""` on one line for a method with no argument besides the request options
  (`O resources/config.py:52`); a longer text wrapped at 80 under an opening `"""` of its own, with no `Args:`
  (`O resources/agencies_with_coverage.py:52-55`). A first paragraph whose wrapped line holds a sentence end with more
  text after it on that line goes on the opening line up to that sentence end, cut from the paragraph as already
  wrapped (`A resources/messages/batches.py:100-108,143-149`; `P resources/files.py:73-77`, `resources/images.py:66-68`).
  One whose first sentence ends a wrapped line is not cut (`P resources/images.py:619-621`, and `:745`, `:871`,
  `:1624`, `:1750`, `:1876`). The rule is UNCONFIRMED: A's spec is not tied to its SHA and P's is not pinned.
- **`Args:`.** Present for any argument besides the request options, even an undocumented path argument
  (`O resources/agency.py:57-64`). One entry per documented argument in signature order, so a stream overload in its
  own (`A resources/completions.py:111,209`), a header argument included (`A resources/models.py:65`), an undocumented
  one left out (`O resources/routes_for_location.py:60-75`). An entry wraps at 80 not counting `name: `, later lines at
  four more spaces (`I resources/embeddings.py:65-91`), with no summary split
  (`O resources/arrivals_and_departures_for_location.py:80-81`, whose field docstring splits it,
  `O types/arrivals_and_departures_for_location_list_params.py:29-32`). Four fixed request-option entries end it
  (`O resources/agency.py:58-64`, `I resources/embeddings.py:93-99`).
- **Overloads.** Every stream overload carries the docstring before `...`; the `@required_args` implementation has none
  (`A resources/completions.py:69-152,367-386`).
- **Path arguments.** A lists one (`A resources/models.py:63`); O lists none (`O resources/agency.py:57-64`) although its
  cached spec describes the parameter. A's spec repeats the description on the parameter's schema and O's does not.
  Neither spec is tied to its SHA, so the rule is UNCONFIRMED.
- **Wrapper properties.** Fixed text with a README link on the SDK's own repository
  (`I resources/embeddings.py:30-35,40-44`, `O resources/agency.py:26-31,36-40`, `A resources/models.py:27-32,37-41`).
  The client's wrapper properties and the sub-resource accessors have none (`I _client.py:128-134`,
  `I resources/classifications/classifications.py:20-22,73-75`).
- **Unexplained.** A and P put a short one-sentence text on the opening line in some methods and not others of the same
  file (`A resources/beta/files.py:80` against `:148`; `P resources/files.py:205` against `:165`).
