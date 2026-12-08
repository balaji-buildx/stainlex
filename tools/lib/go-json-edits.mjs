// The stainlex edits to Go 1.24.0's `encoding/json`, applied by `tools/vendor-go-json.mjs`.
//
// They sit at the points the H fork changes (hypeman-go v0.21.0, `8dd4897`; go-output-observed-v1
// "Licence of the vendored encoding/json fork", and part 2's H-against-A table), and keep the names
// and signatures the v2 runtime calls (`Marshal(v, ...Option)`, `WithSkipCompaction`, `TimeLayout`,
// `TimeMarshaler`, `sentinel.NewNullSentinel`). Every replacement and every comment is written fresh
// by stainlex (G20, ON-56): only those names and the observed behaviour are taken from H.
//
// - `decode.go`: `reflect.Type.OverflowInt` and `OverflowUint` arrived in Go 1.23, so map keys
//   check overflow through `shims` (the one change Go 1.22.12 needs to build the package).
// - `encode.go`: `Marshal` takes options; a `format` struct tag and a `time.Time` encoder pick the
//   time layout (`time.go`); a `TimeMarshaler` encodes itself with that layout; the sentinel null
//   map or slice encodes as `null`; skip-compaction copies a `Marshaler`'s output as it is (`opt.go`).
// - `stream.go`: `RawMessage` is removed, as in H (H's newer vintage, design §3.0.2 clause (b)).
//
// `omitzero` needs no edit: it is Go 1.24.0's own, and vendoring it is what brings it below Go 1.24.
// Each new import goes where gofmt sorts it; the writer sorts again after renaming the module path.

/** The module path every runtime import names; the writer renames it per SDK. */
export const vendorRuntimeModulePath = 'stainlex.invalid/runtime';

/** The vendored package's own import path in the runtime. */
const packagePath = `${vendorRuntimeModulePath}/internal/encoding/json`;

/** The note that opens each Go file stainlex edits, before the Go Authors header. */
const vendoredNote = [
  '// Vendored from Go 1.24.0. Changes to the Go source are marked SHIM() or EDIT(begin) and',
  '// EDIT(end); the stand-ins they call are in package shims.',
  '//',
  '',
].join('\n');

/** The Go Authors header line every vendored file opens with. */
const goAuthorsLine = '// Copyright 2010 The Go Authors. All rights reserved.\n';

/** Go 1.24.0's `RawMessage` block in `stream.go`, removed whole. */
const rawMessageBlock = [
  '// RawMessage is a raw encoded JSON value.',
  '// It implements [Marshaler] and [Unmarshaler] and can',
  '// be used to delay JSON decoding or precompute a JSON encoding.',
  'type RawMessage []byte',
  '',
  '// MarshalJSON returns m as the JSON encoding of m.',
  'func (m RawMessage) MarshalJSON() ([]byte, error) {',
  '\tif m == nil {',
  '\t\treturn []byte("null"), nil',
  '\t}',
  '\treturn m, nil',
  '}',
  '',
  '// UnmarshalJSON sets *m to a copy of data.',
  'func (m *RawMessage) UnmarshalJSON(data []byte) error {',
  '\tif m == nil {',
  '\t\treturn errors.New("json.RawMessage: UnmarshalJSON on nil pointer")',
  '\t}',
  '\t*m = append((*m)[0:0], data...)',
  '\treturn nil',
  '}',
  '',
  'var _ Marshaler = (*RawMessage)(nil)',
  'var _ Unmarshaler = (*RawMessage)(nil)',
  '',
  '',
].join('\n');

/** The upstream files vendored, by name in `src/encoding/json`; the tests are left out. */
export const vendoredGoJsonFiles = [
  'decode.go',
  'encode.go',
  'fold.go',
  'indent.go',
  'scanner.go',
  'stream.go',
  'tables.go',
  'tags.go',
];

/**
 * Declares an edit whose anchor occurs once in its file.
 *
 * @param {string} file - the vendored file's name.
 * @param {string} anchor - the exact upstream text.
 * @param {string} replacement - the text put in its place.
 * @returns {import('../interfaces/vendor-manifest.interface.ts').IVendorEdit} the edit.
 */
function once(file, anchor, replacement) {
  return { file, anchor, replacement, occurrences: 1 };
}

/** The `decode.go` edits: the note, and the overflow checks Go 1.22 lacks on `reflect.Type`. */
const decodeEdits = [
  once('decode.go', goAuthorsLine, `${vendoredNote}${goAuthorsLine}`),
  once('decode.go', '\t"reflect"\n', `\t"reflect"\n\t"${packagePath}/shims"\n`),
  once(
    'decode.go',
    'if err != nil || kt.OverflowInt(n) {',
    '// SHIM(reflect): reflect.Type.OverflowInt is Go 1.23.\n\t\t\t\t\tif err != nil || shims.OverflowInt(kt, n) {',
  ),
  once(
    'decode.go',
    'if err != nil || kt.OverflowUint(n) {',
    '// SHIM(reflect): reflect.Type.OverflowUint is Go 1.23.\n\t\t\t\t\tif err != nil || shims.OverflowUint(kt, n) {',
  ),
];

/** The `encode.go` edits that take options and carry them on `encOpts`. */
const encodeOptionEdits = [
  once('encode.go', goAuthorsLine, `${vendoredNote}${goAuthorsLine}`),
  once('encode.go', '\t"slices"\n', `\t"slices"\n\t"${packagePath}/sentinel"\n`),
  once(
    'encode.go',
    'func Marshal(v any) ([]byte, error) {',
    '// EDIT(begin): options\nfunc Marshal(v any, opts ...Option) ([]byte, error) {\n\t// EDIT(end)',
  ),
  once(
    'encode.go',
    '\terr := e.marshal(v, encOpts{escapeHTML: true})\n\tif err != nil {\n\t\treturn nil, err\n\t}\n\tbuf :=',
    '\t// EDIT(begin): options\n\terr := e.marshal(v, encOpts{escapeHTML: true}.withOptions(opts))\n\t// EDIT(end)\n\tif err != nil {\n\t\treturn nil, err\n\t}\n\tbuf :=',
  ),
  once(
    'encode.go',
    '\tescapeHTML bool\n}\n',
    '\tescapeHTML bool\n\n\t// EDIT(begin): the time layout and skip-compaction\n\ttimefmt        string\n\tskipCompaction bool\n\t// EDIT(end)\n}\n',
  ),
];

/** The `encode.go` edits for time values, `Marshaler` output and the sentinel null. */
const encodeValueEdits = [
  once(
    'encode.go',
    'func newTypeEncoder(t reflect.Type, allowAddr bool) encoderFunc {\n',
    "func newTypeEncoder(t reflect.Type, allowAddr bool) encoderFunc {\n\t// EDIT(begin): time values use the field's time layout\n\tif t == timeType {\n\t\treturn encodeTime\n\t}\n\t// EDIT(end)\n\n",
  ),
  {
    file: 'encode.go',
    anchor:
      '\tb, err := m.MarshalJSON()\n\tif err == nil {\n\t\te.Grow(len(b))\n\t\tout := e.AvailableBuffer()\n\t\tout, err = appendCompact(out, b, opts.escapeHTML)\n',
    replacement:
      '\t// EDIT(begin): a TimeMarshaler encodes itself with the time layout\n\tif encodeTimeMarshaler(e, v, opts) {\n\t\treturn\n\t}\n\t// EDIT(end)\n\tb, err := m.MarshalJSON()\n\tif err == nil {\n\t\te.Grow(len(b))\n\t\tout := e.AvailableBuffer()\n\t\t// EDIT(begin): skip-compaction\n\t\tout, err = appendMarshalerOutput(out, b, opts)\n\t\t// EDIT(end)\n',
    occurrences: 2,
  },
  once(
    'encode.go',
    'func (me mapEncoder) encode(e *encodeState, v reflect.Value, opts encOpts) {\n\tif v.IsNil() {',
    'func (me mapEncoder) encode(e *encodeState, v reflect.Value, opts encOpts) {\n\tif v.IsNil() /* EDIT(begin) */ || sentinel.IsValueNull(v) /* EDIT(end) */ {',
  ),
  once(
    'encode.go',
    'func (se sliceEncoder) encode(e *encodeState, v reflect.Value, opts encOpts) {\n\tif v.IsNil() {',
    'func (se sliceEncoder) encode(e *encodeState, v reflect.Value, opts encOpts) {\n\tif v.IsNil() /* EDIT(begin) */ || sentinel.IsValueNull(v) /* EDIT(end) */ {',
  ),
];

/** The `encode.go` edits that read a field's `format` tag into its encoder. */
const encodeFieldEdits = [
  once(
    'encode.go',
    '\tencoder encoderFunc\n}\n\ntype isZeroer interface {',
    "\tencoder encoderFunc\n\n\t// EDIT(begin): the field's time layout, from its format tag\n\ttimefmt string\n\t// EDIT(end)\n}\n\ntype isZeroer interface {",
  ),
  once(
    'encode.go',
    '\t\t\t\t\t\tquoted:    quoted,\n\t\t\t\t\t}\n',
    '\t\t\t\t\t\tquoted:    quoted,\n\t\t\t\t\t\ttimefmt:   sf.Tag.Get("format"), // EDIT\n\t\t\t\t\t}\n',
  ),
  once(
    'encode.go',
    '\t\tf.encoder = typeEncoder(typeByIndex(t, f.index))\n',
    '\t\tf.encoder = typeEncoder(typeByIndex(t, f.index))\n\t\t// EDIT(begin): the time layout\n\t\tif f.timefmt != "" {\n\t\t\tf.encoder = withTimeLayout(f.timefmt, f.encoder)\n\t\t}\n\t\t// EDIT(end)\n',
  ),
];

/** The `stream.go` edits: `RawMessage` and its now unused `errors` import are removed. */
const streamEdits = [
  once('stream.go', '\t"bytes"\n\t"errors"\n\t"io"\n', '\t"bytes"\n\t"io"\n'),
  once(
    'stream.go',
    rawMessageBlock,
    '// EDIT(begin): RawMessage is removed; SDKs use the standard library type.\n// EDIT(end)\n\n',
  ),
];

/** Every edit, in the order applied. */
export const goJsonEdits = [
  ...decodeEdits,
  ...encodeOptionEdits,
  ...encodeValueEdits,
  ...encodeFieldEdits,
  ...streamEdits,
];
