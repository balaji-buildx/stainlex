package apijson

import (
	"fmt"
	"reflect"
	"slices"

	"github.com/tidwall/gjson"
)

// Bool rules of a validationEntry: the one value accepted, or either.
const (
	acceptFalse  = 0
	acceptTrue   = 1
	acceptEither = -1
)

// legalValues are the values an enum field is known to take.
type legalValues struct {
	strings []string
	// bools is acceptTrue, acceptFalse or acceptEither.
	bools int
	ints  []int64
}

// validationEntry is the known values of one field of a response struct. A
// value outside them still decodes, but loosely, so a union prefers a variant
// whose enum knows the value.
type validationEntry struct {
	field       reflect.StructField
	legalValues legalValues
}

// validationRegistry holds the validation entries of each struct type.
var validationRegistry = map[reflect.Type][]validationEntry{}

// RegisterFieldValidator records the known values of the field of struct T
// whose JSON name is fieldName. It runs at package initialisation, and panics
// on a T that is not a struct or has no such field; float values are accepted
// but not checked.
func RegisterFieldValidator[T any, V string | bool | int | float64](fieldName string, values ...V) {
	parentType := reflect.TypeFor[T]()
	if _, registered := validationRegistry[parentType]; !registered {
		validationRegistry[parentType] = []validationEntry{}
	}
	if parentType.Kind() != reflect.Struct {
		panic(fmt.Sprintf("apijson: cannot initialize validator for non-struct %s", parentType.String()))
	}
	field, found := findFieldByJSONName(parentType, fieldName)
	if !found {
		panic(fmt.Sprintf("apijson: cannot find field %s in struct %s", fieldName, parentType.String()))
	}

	entry := validationEntry{field: field, legalValues: legalValues{bools: acceptEither}}
	switch typed := any(values).(type) {
	case []string:
		entry.legalValues.strings = typed
	case []int:
		entry.legalValues.ints = make([]int64, 0, len(typed))
		for _, value := range typed {
			entry.legalValues.ints = append(entry.legalValues.ints, int64(value))
		}
	case []bool:
		entry.legalValues.bools = legalBools(typed)
	}
	validationRegistry[parentType] = append(validationRegistry[parentType], entry)
}

// findFieldByJSONName returns the first field of a struct whose `json` tag
// names it.
func findFieldByJSONName(structType reflect.Type, name string) (reflect.StructField, bool) {
	for i := 0; i < structType.NumField(); i++ {
		if tag, ok := parseJSONStructTag(structType.Field(i)); ok && tag.name == name {
			return structType.Field(i), true
		}
	}
	return reflect.StructField{}, false
}

// legalBools is the bool rule of a list of known values: one value when they
// all agree, otherwise either.
func legalBools(values []bool) int {
	rule := acceptEither
	for i, value := range values {
		next := acceptFalse
		if value {
			next = acceptTrue
		}
		if i > 0 && rule != next {
			return acceptEither
		}
		rule = next
	}
	return rule
}

// validateString marks the decode loose when a string is not a known value.
func (state *decoderState) validateString(v reflect.Value) {
	if state.validator != nil && !slices.Contains(state.validator.legalValues.strings, v.String()) {
		state.exactness = loose
	}
}

// validateInt marks the decode loose when an integer is not a known value.
func (state *decoderState) validateInt(v reflect.Value) {
	if state.validator != nil && !slices.Contains(state.validator.legalValues.ints, v.Int()) {
		state.exactness = loose
	}
}

// validateBool marks the decode loose when a bool is not the one value known.
func (state *decoderState) validateBool(v reflect.Value) {
	if state.validator == nil {
		return
	}
	switch rule := state.validator.legalValues.bools; {
	case rule == acceptTrue && !v.Bool(), rule == acceptFalse && v.Bool():
		state.exactness = loose
	}
}

// validateOptKind marks the decode loose when the JSON's type is not the kind
// an [param.Opt]'s value holds. Null always fits.
func (state *decoderState) validateOptKind(node gjson.Result, t reflect.Type) {
	if !jsonTypeFitsKind(node.Type, t.Kind()) {
		state.exactness = loose
	}
}

// jsonTypeFitsKind reports whether a JSON value of one type decodes as a Go
// value of a kind without conversion.
func jsonTypeFitsKind(jsonType gjson.Type, kind reflect.Kind) bool {
	switch jsonType {
	case gjson.Null:
		return true
	case gjson.False, gjson.True:
		return kind == reflect.Bool
	case gjson.Number:
		return reflect.Int <= kind && kind <= reflect.Uint64 ||
			kind == reflect.Float32 || kind == reflect.Float64
	case gjson.String:
		return kind == reflect.String
	default:
		return false
	}
}
