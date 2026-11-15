package apiform

import (
	"fmt"
	"io"
	"mime/multipart"
	"net/textproto"
	"path"
	"reflect"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"stainlex.invalid/runtime/packages/param"
)

// encoders caches one encoderFunc per encoderEntry.
var encoders sync.Map

var (
	timeType       = reflect.TypeFor[time.Time]()
	readerType     = reflect.TypeFor[io.Reader]()
	optionalType   = reflect.TypeFor[param.Optional]()
	paramUnionType = reflect.TypeFor[param.APIUnion]()
)

// Marshal writes params as the parts of a multipart form, with arrays in the
// comma format.
func Marshal(value any, writer *multipart.Writer) error {
	return (&encoder{dateFormat: time.RFC3339, arrayFmt: "comma"}).marshal(value, writer)
}

// MarshalRoot is [Marshal] for the params at the root of a request.
func MarshalRoot(value any, writer *multipart.Writer) error {
	return (&encoder{dateFormat: time.RFC3339, arrayFmt: "comma", root: true}).marshal(value, writer)
}

// MarshalWithSettings is [Marshal] with arrays, and the keys of nested
// objects, written in arrayFormat: "comma", "repeat", "brackets",
// "indices:dots" or "indices:brackets".
func MarshalWithSettings(value any, writer *multipart.Writer, arrayFormat string) error {
	return (&encoder{dateFormat: time.RFC3339, arrayFmt: arrayFormat}).marshal(value, writer)
}

// encoder is the state an encoder is built with: the array format, the date
// format the last `format` tag chose, and whether the value is the root.
type encoder struct {
	arrayFmt   string
	dateFormat string
	root       bool
}

type encoderFunc func(key string, value reflect.Value, writer *multipart.Writer) error

// encoderField is one struct field to encode: its tag, its encoder, and its
// index path from the struct.
type encoderField struct {
	tag parsedStructTag
	fn  encoderFunc
	idx []int
}

type encoderEntry struct {
	typ        reflect.Type
	dateFormat string
	arrayFmt   string
	root       bool
}

func (e *encoder) marshal(value any, writer *multipart.Writer) error {
	reflected := reflect.ValueOf(value)
	if !reflected.IsValid() {
		return nil
	}
	return e.typeEncoder(reflected.Type())("", reflected, writer)
}

// typeEncoder returns the encoder of a type, building it once. A recursive
// type meets its own entry while it is being built, and gets a stand-in that
// waits for the finished encoder.
func (e *encoder) typeEncoder(t reflect.Type) encoderFunc {
	entry := encoderEntry{typ: t, dateFormat: e.dateFormat, arrayFmt: e.arrayFmt, root: e.root}
	if cached, ok := encoders.Load(entry); ok {
		return cached.(encoderFunc)
	}
	built := make(chan struct{})
	var finished encoderFunc
	standIn := encoderFunc(func(key string, value reflect.Value, writer *multipart.Writer) error {
		<-built
		return finished(key, value, writer)
	})
	if cached, loaded := encoders.LoadOrStore(entry, standIn); loaded {
		return cached.(encoderFunc)
	}
	finished = e.newTypeEncoder(t)
	close(built)
	encoders.Store(entry, finished)
	return finished
}

func (e *encoder) newTypeEncoder(t reflect.Type) encoderFunc {
	if t.ConvertibleTo(timeType) {
		return e.newTimeTypeEncoder()
	}
	if t.Implements(readerType) {
		return encodeReader
	}
	e.root = false
	switch t.Kind() {
	case reflect.Pointer:
		return e.newPointerEncoder(t)
	case reflect.Struct:
		return e.newStructTypeEncoder(t)
	case reflect.Slice, reflect.Array:
		return e.newArrayTypeEncoder(t)
	case reflect.Map:
		return e.newMapEncoder()
	case reflect.Interface:
		return e.newInterfaceEncoder()
	default:
		return newPrimitiveTypeEncoder(t)
	}
}

// newPointerEncoder encodes what a pointer points at; a nil pointer is left
// out.
func (e *encoder) newPointerEncoder(t reflect.Type) encoderFunc {
	pointee := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		if !value.IsValid() || value.IsNil() {
			return nil
		}
		return pointee(key, value.Elem(), writer)
	}
}

// newPrimitiveTypeEncoder writes a primitive as one text field.
func newPrimitiveTypeEncoder(t reflect.Type) encoderFunc {
	var format func(value reflect.Value) string
	switch t.Kind() {
	case reflect.String:
		format = reflect.Value.String
	case reflect.Bool:
		format = func(value reflect.Value) string { return strconv.FormatBool(value.Bool()) }
	case reflect.Int, reflect.Int16, reflect.Int32, reflect.Int64:
		format = func(value reflect.Value) string { return strconv.FormatInt(value.Int(), 10) }
	case reflect.Uint, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		format = func(value reflect.Value) string { return strconv.FormatUint(value.Uint(), 10) }
	case reflect.Float32, reflect.Float64:
		bitSize := t.Bits()
		format = func(value reflect.Value) string { return strconv.FormatFloat(value.Float(), 'f', -1, bitSize) }
	default:
		return func(string, reflect.Value, *multipart.Writer) error {
			return fmt.Errorf("unknown type received at primitive encoder: %s", t.String())
		}
	}
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		return writer.WriteField(key, format(value))
	}
}

// newArrayTypeEncoder writes an array by the array format: the comma format
// joins the items' printed values into one field, and an empty array writes
// none; the other formats write each item under its own key.
func (e *encoder) newArrayTypeEncoder(t reflect.Type) encoderFunc {
	encodeItem := e.typeEncoder(t.Elem())
	if e.arrayFmt == "comma" {
		return encodeCommaArray
	}
	itemKey := e.arrayKeyEncoder()
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		if itemKey == nil {
			return fmt.Errorf("apiform: unsupported array format")
		}
		for i := 0; i < value.Len(); i++ {
			if err := encodeItem(itemKey(key, i), value.Index(i), writer); err != nil {
				return err
			}
		}
		return nil
	}
}

// encodeCommaArray writes an array's items, printed with fmt, as one field
// of comma-separated values.
func encodeCommaArray(key string, value reflect.Value, writer *multipart.Writer) error {
	if value.Len() == 0 {
		return nil
	}
	items := make([]string, value.Len())
	for i := range items {
		items[i] = fmt.Sprint(value.Index(i).Interface())
	}
	return writer.WriteField(key, strings.Join(items, ","))
}

// arrayKeyEncoder is the key each item of an array is written under, by the
// array format, or nil for a format it does not know.
func (e encoder) arrayKeyEncoder() func(string, int) string {
	switch e.arrayFmt {
	case "comma", "repeat":
		return func(key string, _ int) string { return key }
	case "brackets":
		return func(key string, _ int) string { return key + "[]" }
	case "indices:dots":
		return func(key string, index int) string { return joinKey(key, strconv.Itoa(index), ".", "") }
	case "indices:brackets":
		return func(key string, index int) string { return joinKey(key, strconv.Itoa(index), "[", "]") }
	default:
		return nil
	}
}

// objKeyEncoder is the key a nested object's member is written under:
// `parent[child]` in the brackets format, `parent.child` otherwise, and the
// member's own name at the root.
func (e encoder) objKeyEncoder(parent string) func(string) string {
	if e.arrayFmt == "brackets" {
		return func(child string) string { return joinKey(parent, child, "[", "]") }
	}
	return func(child string) string { return joinKey(parent, child, ".", "") }
}

// joinKey writes child under parent between open and closing, or child alone
// when there is no parent.
func joinKey(parent string, child string, open string, closing string) string {
	if parent == "" {
		return child
	}
	return parent + open + child + closing
}

// structPlan is the encoders of a struct's fields, and of its extra-fields
// map when it has one.
type structPlan struct {
	fields []encoderField
	extras *encoderField
}

// newStructTypeEncoder writes a struct's fields in order of their names, then
// its extra fields. An [param.Opt] and a param union have encoders of their
// own.
func (e *encoder) newStructTypeEncoder(t reflect.Type) encoderFunc {
	if t.Implements(optionalType) {
		return e.newRichFieldTypeEncoder(t)
	}
	if embedsParamUnion(t) {
		return e.newStructUnionTypeEncoder(t)
	}
	plan := &structPlan{}
	e.planStructFields(t, plan, nil)
	// A stable sort keeps two fields of one name in their declared order.
	sort.SliceStable(plan.fields, func(i, j int) bool {
		return plan.fields[i].tag.name < plan.fields[j].tag.name
	})
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		memberKey := e.objKeyEncoder(key)
		for _, field := range plan.fields {
			if err := field.fn(memberKey(field.tag.name), value.FieldByIndex(field.idx), writer); err != nil {
				return err
			}
		}
		if plan.extras == nil {
			return nil
		}
		return e.encodeMapEntries(key, value.FieldByIndex(plan.extras.idx), writer)
	}
}

// embedsParamUnion reports whether a struct is a param union: it embeds
// [param.APIUnion].
func embedsParamUnion(t reflect.Type) bool {
	for i := 0; i < t.NumField(); i++ {
		if field := t.Field(i); field.Anonymous && field.Type == paramUnionType {
			return true
		}
	}
	return false
}

// planStructFields adds the encoders of a struct's fields to plan, through
// embedded structs. Only exported fields with a named `form` or `json` tag
// are written; the extra-fields map counts only at the top level.
func (e *encoder) planStructFields(t reflect.Type, plan *structPlan, parent []int) {
	for i := 0; i < t.NumField(); i++ {
		field := t.Field(i)
		// Each field gets its own copy of the path: a shared backing array
		// would let a field three embeddings deep overwrite its sibling's path.
		index := append(append([]int{}, parent...), i)
		if !field.IsExported() {
			continue
		}
		if field.Anonymous {
			e.planStructFields(field.Type, plan, index)
			continue
		}
		tag, ok := parseFormStructTag(field)
		switch {
		case !ok:
		case tag.extras && len(parent) == 0:
			plan.extras = &encoderField{tag, e.typeEncoder(field.Type.Elem()), index}
		case tag.name != "-" && tag.name != "":
			plan.fields = append(plan.fields, encoderField{tag, e.fieldEncoder(field, tag), index})
		}
	}
}

// fieldEncoder builds a field's encoder under the date format its `format`
// tag names, and leaves the encoder's own format as it was. An `omitzero`
// field writes nothing when zero; otherwise a zero field with a `default`
// tag writes the default.
func (e *encoder) fieldEncoder(field reflect.StructField, tag parsedStructTag) encoderFunc {
	previous := e.dateFormat
	defer func() { e.dateFormat = previous }()
	if format, ok := parseFormatStructTag(field); ok {
		switch format {
		case "date-time":
			e.dateFormat = time.RFC3339
		case "date":
			e.dateFormat = "2006-01-02"
		}
	}
	encode := e.typeEncoder(field.Type)
	switch {
	case tag.omitzero:
		return func(key string, value reflect.Value, writer *multipart.Writer) error {
			if value.IsZero() {
				return nil
			}
			return encode(key, value, writer)
		}
	case tag.defaultValue != nil:
		defaultValue := reflect.ValueOf(tag.defaultValue)
		return func(key string, value reflect.Value, writer *multipart.Writer) error {
			if value.IsZero() {
				return encode(key, defaultValue, writer)
			}
			return encode(key, value, writer)
		}
	default:
		return encode
	}
}

// newStructUnionTypeEncoder writes a param union as its first variant field
// that is set; a union with none set is an error.
func (e *encoder) newStructUnionTypeEncoder(t reflect.Type) encoderFunc {
	variants := make([]encoderFunc, t.NumField())
	for i := range variants {
		if field := t.Field(i); !field.Anonymous || field.Type != paramUnionType {
			variants[i] = e.typeEncoder(field.Type)
		}
	}
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		for i, encode := range variants {
			variant := value.Field(i)
			if variant.Type() != paramUnionType && !variant.IsZero() {
				return encode(key, variant, writer)
			}
		}
		return fmt.Errorf("apiform: union %s has no field set", t.String())
	}
}

func (e *encoder) newTimeTypeEncoder() encoderFunc {
	layout := e.dateFormat
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		return writer.WriteField(key, value.Convert(timeType).Interface().(time.Time).Format(layout))
	}
}

// newInterfaceEncoder writes the value an interface holds, by its dynamic
// type, with a copy of the encoder state as it is now.
func (e *encoder) newInterfaceEncoder() encoderFunc {
	state := *e
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		held := value.Elem()
		if !held.IsValid() {
			return nil
		}
		return state.typeEncoder(held.Type())(key, held, writer)
	}
}

var quoteEscaper = strings.NewReplacer(`\`, `\\`, `"`, `\"`)

// escapeQuotes escapes backslashes and double quotes for a quoted header
// value.
func escapeQuotes(s string) string {
	return quoteEscaper.Replace(s)
}

// encodeReader writes a reader as a file part. The file name is the reader's
// Filename, else the base of its Name, else "anonymous_file"; the content
// type is its ContentType, else "application/octet-stream".
func encodeReader(key string, value reflect.Value, writer *multipart.Writer) error {
	reader, ok := value.Convert(readerType).Interface().(io.Reader)
	if !ok {
		return nil
	}
	filename := "anonymous_file"
	switch named := reader.(type) {
	case interface{ Filename() string }:
		filename = named.Filename()
	case interface{ Name() string }:
		filename = path.Base(named.Name())
	}
	contentType := "application/octet-stream"
	if typed, ok := reader.(interface{ ContentType() string }); ok {
		contentType = typed.ContentType()
	}

	// The part header is the one multipart.CreateFormFile writes, with the
	// reader's own content type.
	header := textproto.MIMEHeader{}
	header.Set("Content-Disposition", fmt.Sprintf(`form-data; name="%s"; filename="%s"`, escapeQuotes(key), escapeQuotes(filename)))
	header.Set("Content-Type", contentType)
	part, err := writer.CreatePart(header)
	if err != nil {
		return err
	}
	_, err = io.Copy(part, reader)
	return err
}

// encodeMapEntries writes each entry of a map as a member of the object at
// key, in order of the entry keys, which must be strings.
func (e *encoder) encodeMapEntries(key string, value reflect.Value, writer *multipart.Writer) error {
	keys := make([]string, 0, value.Len())
	entries := map[string]reflect.Value{}
	for iterator := value.MapRange(); iterator.Next(); {
		if iterator.Key().Kind() != reflect.String {
			return fmt.Errorf("cannot encode a map with a non string key")
		}
		entryKey := iterator.Key().String()
		keys = append(keys, entryKey)
		entries[entryKey] = iterator.Value()
	}
	sort.Strings(keys)

	encodeValue := e.typeEncoder(value.Type().Elem())
	memberKey := e.objKeyEncoder(key)
	for _, entryKey := range keys {
		if err := encodeValue(memberKey(entryKey), entries[entryKey], writer); err != nil {
			return err
		}
	}
	return nil
}

func (e *encoder) newMapEncoder() encoderFunc {
	return func(key string, value reflect.Value, writer *multipart.Writer) error {
		return e.encodeMapEntries(key, value, writer)
	}
}

// WriteExtras writes extra string fields to a form. It stops at the first
// value that is not a string, or that fails to write, and returns that
// write's error.
func WriteExtras(writer *multipart.Writer, extras map[string]any) error {
	for key, value := range extras {
		text, isText := value.(string)
		if !isText {
			return nil
		}
		if err := writer.WriteField(key, text); err != nil {
			return err
		}
	}
	return nil
}
