package apiquery

import (
	"encoding/json"
	"fmt"
	"reflect"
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
	marshalerType  = reflect.TypeFor[json.Marshaler]()
	optionalType   = reflect.TypeFor[param.Optional]()
	paramUnionType = reflect.TypeFor[param.APIUnion]()
)

// encoder is the state an encoder is built with: the date format the last
// `format` tag chose, whether the value is the root, and the query settings.
type encoder struct {
	dateFormat string
	root       bool
	settings   QuerySettings
}

type encoderFunc func(key string, value reflect.Value) ([]Pair, error)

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
	root       bool
	settings   QuerySettings
}

// Pair is one query parameter: a key and its value.
type Pair struct {
	key   string
	value string
}

// typeEncoder returns the encoder of a type, building it once. A recursive
// type meets its own entry while it is being built, and gets a stand-in that
// waits for the finished encoder.
func (e *encoder) typeEncoder(t reflect.Type) encoderFunc {
	entry := encoderEntry{typ: t, dateFormat: e.dateFormat, root: e.root, settings: e.settings}
	if cached, ok := encoders.Load(entry); ok {
		return cached.(encoderFunc)
	}
	built := make(chan struct{})
	var finished encoderFunc
	standIn := encoderFunc(func(key string, value reflect.Value) ([]Pair, error) {
		<-built
		return finished(key, value)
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
	if t.Implements(optionalType) {
		return e.newRichFieldTypeEncoder(t)
	}
	if !e.root && t.Implements(marshalerType) {
		return encodeMarshaler
	}
	e.root = false
	switch t.Kind() {
	case reflect.Pointer:
		return e.newPointerEncoder(t)
	case reflect.Struct:
		return e.newStructTypeEncoder(t)
	case reflect.Array, reflect.Slice:
		return e.newArrayTypeEncoder(t)
	case reflect.Map:
		return e.newMapEncoder(t)
	case reflect.Interface:
		return e.newInterfaceEncoder()
	default:
		return newPrimitiveTypeEncoder(t)
	}
}

// encodeMarshaler sends the JSON a value encodes itself to as one parameter.
func encodeMarshaler(key string, value reflect.Value) ([]Pair, error) {
	encoded, err := value.Interface().(json.Marshaler).MarshalJSON()
	if err != nil {
		return nil, fmt.Errorf("apiquery: json fallback marshal error %s", err)
	}
	return []Pair{{key, string(encoded)}}, nil
}

// newPointerEncoder encodes what a pointer points at; a nil pointer is left
// out.
func (e *encoder) newPointerEncoder(t reflect.Type) encoderFunc {
	pointee := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) ([]Pair, error) {
		if !value.IsValid() || value.IsNil() {
			return nil, nil
		}
		return pointee(key, value.Elem())
	}
}

// newStructTypeEncoder encodes a struct's exported fields that have a
// `query` tag, in the order they are declared, each under its key path. An
// inline field is encoded under the struct's own key. A field that fails
// still lets the others encode, and the last error is returned.
func (e *encoder) newStructTypeEncoder(t reflect.Type) encoderFunc {
	if t.Implements(optionalType) {
		return e.newRichFieldTypeEncoder(t)
	}
	if embedsParamUnion(t) {
		return e.newStructUnionTypeEncoder(t)
	}
	fields := e.planStructFields(t, nil, nil)
	return func(key string, value reflect.Value) ([]Pair, error) {
		var pairs []Pair
		var lastErr error
		for _, field := range fields {
			fieldKey := key
			if !field.tag.inline {
				fieldKey = e.renderKeyPath(key, field.tag.name)
			}
			fieldPairs, err := field.fn(fieldKey, value.FieldByIndex(field.idx))
			if err != nil {
				lastErr = err
			}
			pairs = append(pairs, fieldPairs...)
		}
		return pairs, lastErr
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

// planStructFields appends the encoders of a struct's fields, through
// embedded structs, to fields. A field named "-" or with no name is skipped
// unless it is inline.
func (e *encoder) planStructFields(t reflect.Type, parent []int, fields []encoderField) []encoderField {
	for i := 0; i < t.NumField(); i++ {
		field := t.Field(i)
		// Each field gets its own copy of the path: a shared backing array
		// would let a field three embeddings deep overwrite its sibling's path.
		index := append(append([]int{}, parent...), i)
		if !field.IsExported() {
			continue
		}
		if field.Anonymous {
			fields = e.planStructFields(field.Type, index, fields)
			continue
		}
		tag, ok := parseQueryStructTag(field)
		if !ok || ((tag.name == "-" || tag.name == "") && !tag.inline) {
			continue
		}
		fields = append(fields, encoderField{tag, e.formattedEncoder(field, tag.omitzero), index})
	}
	return fields
}

// formattedEncoder builds a field's encoder under the date format its
// `format` tag names, and leaves the encoder's own format as it was. An
// `omitzero` field sends nothing when it is its type's zero value.
func (e *encoder) formattedEncoder(field reflect.StructField, omitZero bool) encoderFunc {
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
	if !omitZero {
		return encode
	}
	return func(key string, value reflect.Value) ([]Pair, error) {
		if value.IsZero() {
			return nil, nil
		}
		return encode(key, value)
	}
}

// newStructUnionTypeEncoder encodes a param union as its first variant
// field that is set; a union with none set is an error.
func (e *encoder) newStructUnionTypeEncoder(t reflect.Type) encoderFunc {
	variants := make([]encoderFunc, t.NumField())
	for i := range variants {
		if field := t.Field(i); !field.Anonymous || field.Type != paramUnionType {
			variants[i] = e.typeEncoder(field.Type)
		}
	}
	return func(key string, value reflect.Value) ([]Pair, error) {
		for i, encode := range variants {
			variant := value.Field(i)
			if variant.Type() != paramUnionType && !variant.IsZero() {
				return encode(key, variant)
			}
		}
		return nil, fmt.Errorf("apiquery: union %s has no field set", t.String())
	}
}

// newMapEncoder encodes each entry under its key path. A key must encode to
// a single value; an entry that fails still lets the others encode, and the
// last error is returned.
func (e *encoder) newMapEncoder(t reflect.Type) encoderFunc {
	encodeKey := e.typeEncoder(t.Key())
	encodeValue := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) ([]Pair, error) {
		var pairs []Pair
		var lastErr error
		for iterator := value.MapRange(); iterator.Next(); {
			keyParts, err := encodeKey("", iterator.Key())
			if err != nil {
				return nil, err
			}
			if len(keyParts) != 1 {
				return nil, fmt.Errorf("apiquery: unexpected number of parts for encoded map key, map may contain non-primitive")
			}
			entryPairs, err := encodeValue(e.renderKeyPath(key, keyParts[0].value), iterator.Value())
			if err != nil {
				lastErr = err
			}
			pairs = append(pairs, entryPairs...)
		}
		return pairs, lastErr
	}
}

// renderKeyPath writes a nested key under its parent's, by the nested format.
func (e *encoder) renderKeyPath(key string, subkey string) string {
	switch {
	case key == "":
		return subkey
	case e.settings.NestedFormat == NestedQueryFormatDots:
		return key + "." + subkey
	default:
		return key + "[" + subkey + "]"
	}
}

// newArrayTypeEncoder encodes an array by the array format. The indices
// format is not supported, and panics when an encoder is built for it.
func (e *encoder) newArrayTypeEncoder(t reflect.Type) encoderFunc {
	switch e.settings.ArrayFormat {
	case ArrayQueryFormatComma:
		return e.newCommaArrayEncoder(t)
	case ArrayQueryFormatRepeat:
		return e.newRepeatedArrayEncoder(t, "")
	case ArrayQueryFormatIndices:
		panic("The array indices format is not supported yet")
	case ArrayQueryFormatBrackets:
		return e.newRepeatedArrayEncoder(t, "[]")
	default:
		panic(fmt.Sprintf("Unknown ArrayFormat value: %d", e.settings.ArrayFormat))
	}
}

// newRepeatedArrayEncoder writes each item as its own parameter, under the
// key with suffix; an item that fails still lets the others encode, and the
// last error is returned. The brackets format sends an empty array as no
// parameters, but not nil.
func (e *encoder) newRepeatedArrayEncoder(t reflect.Type, suffix string) encoderFunc {
	encodeItem := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) ([]Pair, error) {
		var pairs []Pair
		if suffix != "" {
			pairs = []Pair{}
		}
		var lastErr error
		for i := 0; i < value.Len(); i++ {
			itemPairs, err := encodeItem(key+suffix, value.Index(i))
			if err != nil {
				lastErr = err
			}
			pairs = append(pairs, itemPairs...)
		}
		return pairs, lastErr
	}
}

// newCommaArrayEncoder joins the items' values with commas into one
// parameter; an array with no values sends none, and an item that fails
// fails the array.
func (e *encoder) newCommaArrayEncoder(t reflect.Type) encoderFunc {
	encodeItem := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) ([]Pair, error) {
		var parts []string
		for i := 0; i < value.Len(); i++ {
			itemPairs, err := encodeItem("", value.Index(i))
			if err != nil {
				return nil, err
			}
			for _, pair := range itemPairs {
				parts = append(parts, pair.value)
			}
		}
		if len(parts) == 0 {
			return []Pair{}, nil
		}
		return []Pair{{key, strings.Join(parts, ",")}}, nil
	}
}

// newPrimitiveTypeEncoder writes a primitive as text. A pointer to one sends
// what it points at, or nothing when nil; a kind it does not know sends
// nothing.
func newPrimitiveTypeEncoder(t reflect.Type) encoderFunc {
	if t.Kind() == reflect.Pointer {
		pointee := newPrimitiveTypeEncoder(t.Elem())
		return func(key string, value reflect.Value) ([]Pair, error) {
			if !value.IsValid() || value.IsNil() {
				return nil, nil
			}
			return pointee(key, value.Elem())
		}
	}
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
		format = func(value reflect.Value) string { return strconv.FormatFloat(value.Float(), 'f', -1, 64) }
	case reflect.Complex64, reflect.Complex128:
		bitSize := t.Bits()
		format = func(value reflect.Value) string { return strconv.FormatComplex(value.Complex(), 'f', -1, bitSize) }
	default:
		return func(string, reflect.Value) ([]Pair, error) { return nil, nil }
	}
	return func(key string, value reflect.Value) ([]Pair, error) {
		return []Pair{{key, format(value)}}, nil
	}
}

func (e *encoder) newTimeTypeEncoder() encoderFunc {
	layout := e.dateFormat
	return func(key string, value reflect.Value) ([]Pair, error) {
		return []Pair{{key, value.Convert(timeType).Interface().(time.Time).Format(layout)}}, nil
	}
}

// newInterfaceEncoder encodes the value an interface holds, by its dynamic
// type, with a copy of the encoder state as it is now.
func (e *encoder) newInterfaceEncoder() encoderFunc {
	state := *e
	return func(key string, value reflect.Value) ([]Pair, error) {
		held := value.Elem()
		if !held.IsValid() {
			return nil, nil
		}
		return state.typeEncoder(held.Type())(key, held)
	}
}
