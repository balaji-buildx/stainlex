package apiquery

import (
	"encoding/json"
	"fmt"
	"reflect"
	"strconv"
	"strings"
	"sync"
	"time"

	"stainlex.invalid/runtime/internal/param"
)

// encoders caches one encoderFunc per encoderEntry.
var encoders sync.Map

var (
	timeType      = reflect.TypeOf(time.Time{})
	marshalerType = reflect.TypeOf((*json.Marshaler)(nil)).Elem()
	fieldLikeType = reflect.TypeOf((*param.FieldLike)(nil)).Elem()
)

// encoder is the state an encoder is built with: the date format the last
// `format` tag chose, whether the value is the root, and the query settings.
type encoder struct {
	dateFormat string
	root       bool
	settings   QuerySettings
}

type encoderFunc func(key string, value reflect.Value) []Pair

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

// typeEncoder returns the encoder of a type, building it once. A recursive type
// meets its own entry while it is being built, and gets a stand-in that waits
// for the finished encoder.
func (e *encoder) typeEncoder(t reflect.Type) encoderFunc {
	entry := encoderEntry{typ: t, dateFormat: e.dateFormat, root: e.root, settings: e.settings}
	if cached, ok := encoders.Load(entry); ok {
		return cached.(encoderFunc)
	}
	built := make(chan struct{})
	var finished encoderFunc
	standIn := encoderFunc(func(key string, value reflect.Value) []Pair {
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
	if !e.root && t.Implements(marshalerType) {
		// The JSON a value encodes itself to is sent as one parameter; an error
		// sends what was encoded, which may be nothing.
		return func(key string, value reflect.Value) []Pair {
			encoded, _ := value.Interface().(json.Marshaler).MarshalJSON()
			return []Pair{{key, string(encoded)}}
		}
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

// newPointerEncoder encodes what a pointer points at; a nil pointer is left out.
func (e *encoder) newPointerEncoder(t reflect.Type) encoderFunc {
	pointee := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) []Pair {
		if !value.IsValid() || value.IsNil() {
			return nil
		}
		return pointee(key, value.Elem())
	}
}

// newStructTypeEncoder encodes a struct's exported fields that have a `query`
// tag, in the order they are declared, each under its key path. An inline
// field is encoded under the struct's own key.
func (e *encoder) newStructTypeEncoder(t reflect.Type) encoderFunc {
	if t.Implements(fieldLikeType) {
		return e.newFieldTypeEncoder(t)
	}
	fields := e.planStructFields(t, nil, nil)
	return func(key string, value reflect.Value) []Pair {
		var pairs []Pair
		for _, field := range fields {
			fieldKey := key
			if !field.tag.inline {
				fieldKey = e.renderKeyPath(key, field.tag.name)
			}
			pairs = append(pairs, field.fn(fieldKey, value.FieldByIndex(field.idx))...)
		}
		return pairs
	}
}

// planStructFields appends the encoders of a struct's fields, through embedded
// structs, to fields.
func (e *encoder) planStructFields(t reflect.Type, parent []int, fields []encoderField) []encoderField {
	for i := 0; i < t.NumField(); i++ {
		field := t.Field(i)
		// Each field gets its own copy of the path: a shared backing array would
		// let a field three embeddings deep overwrite its sibling's path.
		index := append(append([]int{}, parent...), i)
		if !field.IsExported() {
			continue
		}
		if field.Anonymous {
			fields = e.planStructFields(field.Type, index, fields)
			continue
		}
		tag, ok := parseQueryStructTag(field)
		if !ok || (tag.name == "-" && !tag.inline) {
			continue
		}
		fields = append(fields, encoderField{tag, e.formattedEncoder(field), index})
	}
	return fields
}

// formattedEncoder builds a field's encoder under the date format its `format`
// tag names, and leaves the encoder's own format as it was.
func (e *encoder) formattedEncoder(field reflect.StructField) encoderFunc {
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
	return e.typeEncoder(field.Type)
}

// newMapEncoder encodes each entry under its key path. A key must encode to a
// single value.
func (e *encoder) newMapEncoder(t reflect.Type) encoderFunc {
	encodeKey := e.typeEncoder(t.Key())
	encodeValue := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) []Pair {
		var pairs []Pair
		for iterator := value.MapRange(); iterator.Next(); {
			keyParts := encodeKey("", iterator.Key())
			if len(keyParts) != 1 {
				panic("Unexpected number of parts for encoded map key. Are you using a non-primitive for this map?")
			}
			pairs = append(pairs, encodeValue(e.renderKeyPath(key, keyParts[0].value), iterator.Value())...)
		}
		return pairs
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

// newArrayTypeEncoder encodes an array by the array format.
func (e *encoder) newArrayTypeEncoder(t reflect.Type) encoderFunc {
	if e.settings.ArrayFormat == ArrayQueryFormatComma {
		return e.newCommaArrayEncoder(t)
	}
	itemKey := e.arrayItemKey()
	encodeItem := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) []Pair {
		pairs := []Pair{}
		for i := 0; i < value.Len(); i++ {
			pairs = append(pairs, encodeItem(itemKey(key, i), value.Index(i))...)
		}
		return pairs
	}
}

// arrayItemKey is the key each item of an array is written under, by the
// array format.
func (e *encoder) arrayItemKey() func(key string, index int) string {
	switch e.settings.ArrayFormat {
	case ArrayQueryFormatRepeat:
		return func(key string, _ int) string { return key }
	case ArrayQueryFormatIndices:
		return func(key string, index int) string { return key + "[" + strconv.Itoa(index) + "]" }
	case ArrayQueryFormatBrackets:
		return func(key string, _ int) string { return key + "[]" }
	default:
		panic(fmt.Sprintf("Unknown ArrayFormat value: %d", e.settings.ArrayFormat))
	}
}

// newCommaArrayEncoder joins the items' values with commas into one parameter;
// an array with no values sends none.
func (e *encoder) newCommaArrayEncoder(t reflect.Type) encoderFunc {
	encodeItem := e.typeEncoder(t.Elem())
	return func(key string, value reflect.Value) []Pair {
		var parts []string
		for i := 0; i < value.Len(); i++ {
			for _, pair := range encodeItem("", value.Index(i)) {
				parts = append(parts, pair.value)
			}
		}
		if len(parts) == 0 {
			return []Pair{}
		}
		return []Pair{{key, strings.Join(parts, ",")}}
	}
}

// newPrimitiveTypeEncoder writes a primitive as text. A kind it does not know
// sends nothing.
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
		format = func(value reflect.Value) string { return strconv.FormatFloat(value.Float(), 'f', -1, 64) }
	case reflect.Complex64, reflect.Complex128:
		bitSize := t.Bits()
		format = func(value reflect.Value) string { return strconv.FormatComplex(value.Complex(), 'f', -1, bitSize) }
	default:
		return func(string, reflect.Value) []Pair { return nil }
	}
	return func(key string, value reflect.Value) []Pair {
		return []Pair{{key, format(value)}}
	}
}

// newFieldTypeEncoder encodes a [param.Field]: nothing when it is not present
// or null, else its raw value when set, else its value.
func (e *encoder) newFieldTypeEncoder(t reflect.Type) encoderFunc {
	valueField, _ := t.FieldByName("Value")
	encodeValue := e.typeEncoder(valueField.Type)
	return func(key string, value reflect.Value) []Pair {
		raw := value.FieldByName("Raw")
		switch {
		case !value.FieldByName("Present").Bool(), value.FieldByName("Null").Bool():
			return nil
		case !raw.IsNil():
			return e.typeEncoder(raw.Type())(key, raw)
		default:
			return encodeValue(key, value.FieldByName("Value"))
		}
	}
}

func (e *encoder) newTimeTypeEncoder() encoderFunc {
	layout := e.dateFormat
	return func(key string, value reflect.Value) []Pair {
		return []Pair{{key, value.Convert(timeType).Interface().(time.Time).Format(layout)}}
	}
}

// newInterfaceEncoder encodes the value an interface holds, by its dynamic
// type, with a copy of the encoder state as it is now.
func (e *encoder) newInterfaceEncoder() encoderFunc {
	state := *e
	return func(key string, value reflect.Value) []Pair {
		held := value.Elem()
		if !held.IsValid() {
			return nil
		}
		return state.typeEncoder(held.Type())(key, held)
	}
}
