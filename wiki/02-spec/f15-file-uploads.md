---
id: F15
title: File uploads, multipart and binary responses
status: specified
area: runtime
phase: 1
depends_on: [F6, F8, F12, F19]
stainless_keys: []
---

# F15 — File uploads, multipart and binary responses

**Area: runtime · Phase 1 · Stainless parity: full**

Stainlex is an open-source SDK generator that rebuilds Stainless and reads an unchanged `stainless.yml`
natively. This feature covers file uploads in `multipart/form-data` requests, raw binary request bodies
such as `application/octet-stream`, and binary responses such as PDFs and audio. In each case the user
passes or receives a file in their language's native form, and the SDK handles encoding, filenames and
content types.

**Must do**
- **Detect file fields.**
  - A `multipart/form-data` request property with `format: binary` becomes a file parameter.
  - In OpenAPI 3.1, stainlex also treats `contentMediaType` on a string property as a file. This is a
    stainlex choice: Stainless's handling of 3.1 binary encodings is UNCONFIRMED.
  - An upload endpoint with an invalid body or file schema is `Method/InvalidBinaryUpload` (Error).
- **Binary request bodies.**
  - A non-JSON, non-multipart request body (e.g. `application/octet-stream`) becomes a single body
    parameter that accepts the native file types listed below.
  - An optional binary body is made required, with `Method/OptionalBinaryRequestBody` (Note).
- **Binary responses.**
  - A response whose content type is not JSON, and not a configured stream ([F14](f14-streaming-and-websockets.md)),
    returns a binary-response object. The object exposes the bytes, a stream and the headers, and has a
    helper to write to a file.
  - `text/*` responses need a `type: string` schema. Otherwise the SDK raises
    `Response/SchemaTypeNotValidForText` (Note).
  - Other unsupported response content types raise `Response/UnsupportedContentType` (Note).
- **Per-language media types.** `x-stainless-only` on a Media Type Object ([F8](f08-openapi-extensions.md))
  restricts that content type to the listed languages. When an operation offers both JSON and multipart,
  each language therefore gets exactly one request encoding.

**Target contract** (tested by [F20](f20-target-contract.md))
1. **Multipart encoding** follows RFC 7578.
   - Each file part carries a `filename` and a `Content-Type`.
   - Scalar fields are sent as text parts.
   - Nested objects are sent as JSON-encoded text parts. Stainless's nested encoding is UNCONFIRMED and
     pinned by the conformance fixture.
   - The boundary is random per request, and no test asserts on it.
2. **Filename and type resolution.**
   - Use the explicit name and type the user gave.
   - Otherwise, derive them from the file path or file object.
   - Otherwise, fall back to filename `upload` and type `application/octet-stream`. The fallback values
     are a stainlex choice, and Stainless's are UNCONFIRMED.
3. **Arrays in multipart** are encoded according to `multipart_settings.array_format`:
   - `comma`: one part `tags=a,b`
   - `repeat`: one part per element, `tags`
   - `indices`: `tags[0]`, `tags[1]`
   - `brackets`: `tags[]`
4. **When `array_format` is unset**, each language keeps its Stainless default, so that existing SDKs do
   not change on the wire (P2). This is one of the contract's documented per-language exceptions:

| Language | Default `multipart_settings.array_format` |
|---|---|
| TypeScript, Python | `brackets` |
| Ruby, PHP | `repeat` |
| Go (v1 generator) | `indices`, dot-separated |
| Java, Kotlin, C#, Go (v2 generator) | inherits `query_settings.array_format` ([F19](f19-serialisation-and-presence.md)) |

   When it *is* set, every target encodes identically.
5. **Retries.**
   - An upload built from bytes or a file path can be replayed, so it is retried under
     [F12](f12-retries-timeouts-idempotency.md).
   - An upload built from a one-shot stream is not retried. The first failure is raised.
6. **Memory.** Binary responses are not buffered unless the user asks for the bytes. Writing to a file
   streams the body.

**Per-language surface**
- **TypeScript:**
  - Uploads accept `File`, `Blob`, a fetch `Response`, `fs.ReadStream`, or the result of
    `toFile(data, name, {type})`.
  - The Stainless README also mentions `toStreamingFile` ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)).
  - A binary response is the fetch `Response`.
- **Python:** uploads accept `bytes`, a file-like object, an `os.PathLike`, or a
  `(filename, contents, media_type)` tuple. Binary responses offer `.read()`, `.iter_bytes()` and
  `.write_to_file()`. Those method names are UNCONFIRMED for the generator default.
- **Go:** uploads accept `io.Reader`, with a `File(reader, name, contentType)` helper. A binary response
  is the `*http.Response`.

**Stainless behaviour honoured**
- File parameters come from `format: binary` multipart properties, with per-language input types
  ([raw 02 §1](../99-method/raw/02-sdk-runtime-and-targets.md)). The Python types are confirmed in S34.
- `multipart_settings.array_format` values and per-language defaults come from S3. Codes come from S9.
  `x-stainless-only` comes from S1.
- Reference: [SDK runtime features](../03-stainless-reference/sdk-runtime-features.md),
  [config reference](../03-stainless-reference/config-reference.md).

**Out of scope**
- Resumable or chunked uploads, and presigned-URL helpers. Those are custom code.
- `application/x-www-form-urlencoded` bodies. Their handling in Stainless is UNCONFIRMED. Stainlex
  encodes them with the [F19](f19-serialisation-and-presence.md) query rules and raises a Note.

**Evidence** — S-numbers refer to [raw 05](../99-method/raw/05-spec-runtime-research.md).
- S1: https://www.stainless.com/docs/openapi/extensions/, retrieved 2026-10-28.
- S3: https://www.stainless.com/docs/reference/config/, retrieved 2026-10-28.
- S9: https://www.stainless.com/docs/reference/diagnostics/, retrieved 2026-10-28.
- S34: https://raw.githubusercontent.com/openai/openai-python/main/README.md, retrieved 2026-10-28.
- RFC 7578: https://www.rfc-editor.org/rfc/rfc7578, retrieved 2026-10-28.

**Acceptance** (conformance scenarios)
1. Uploading a 1 MB file from a path sends one part named after the property, with
   `filename="report.pdf"` and `Content-Type: application/pdf`.
2. With `multipart_settings.array_format: repeat`, `tags: ["a","b"]` produces two `tags` parts in every
   target.
3. With the setting unset, TypeScript sends `tags[]` and Ruby sends `tags`. The difference is
   documented and expected.
4. An upload from bytes that receives 503 then 200 is retried and succeeds. The same upload from a
   one-shot stream raises the 503.
5. A `GET` returning `application/pdf` is written to disk without the whole body being held in memory.

---

**Depends on:** [F6](f06-resources-and-methods.md), [F8](f08-openapi-extensions.md),
[F12](f12-retries-timeouts-idempotency.md), [F19](f19-serialisation-and-presence.md)
**Applies:** [P2, P4, P7](../01-principles/principles.md) · **Catalogue:** [all features](index.md)
