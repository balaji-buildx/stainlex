package apiquery

import (
	"reflect"
	"strings"
)

const queryStructTag = "query"
const formatStructTag = "format"

// parsedStructTag is what the `query` tag of a field says.
type parsedStructTag struct {
	name      string
	omitempty bool
	omitzero  bool
	inline    bool
}

// parseQueryStructTag reads a field's `query` tag: its name, then its options.
func parseQueryStructTag(field reflect.StructField) (parsedStructTag, bool) {
	raw, ok := field.Tag.Lookup(queryStructTag)
	if !ok {
		return parsedStructTag{}, false
	}
	name, options, _ := strings.Cut(raw, ",")
	tag := parsedStructTag{name: name}
	for _, option := range strings.Split(options, ",") {
		switch option {
		case "omitempty":
			tag.omitempty = true
		case "omitzero":
			tag.omitzero = true
		case "inline":
			tag.inline = true
		}
	}
	return tag, true
}

// parseFormatStructTag reads a field's `format` tag, such as `date`.
func parseFormatStructTag(field reflect.StructField) (string, bool) {
	return field.Tag.Lookup(formatStructTag)
}
