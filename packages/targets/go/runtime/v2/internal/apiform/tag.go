package apiform

import (
	"reflect"
	"strings"
)

const apiStructTag = "api"
const jsonStructTag = "json"
const formStructTag = "form"
const formatStructTag = "format"
const defaultStructTag = "default"

// parsedStructTag is what the `form` (or `json`), `api` and `default` tags of
// a field say.
type parsedStructTag struct {
	name         string
	required     bool
	extras       bool
	metadata     bool
	omitzero     bool
	defaultValue any
}

// parseFormStructTag reads a field's `form` tag, or its `json` tag when it
// has none: the name, then the options. The `api` and `default` tags are read
// beside it.
func parseFormStructTag(field reflect.StructField) (parsedStructTag, bool) {
	raw, ok := field.Tag.Lookup(formStructTag)
	if !ok {
		if raw, ok = field.Tag.Lookup(jsonStructTag); !ok {
			return parsedStructTag{}, false
		}
	}
	name, options, _ := strings.Cut(raw, ",")
	tag := parsedStructTag{name: name}
	for _, option := range strings.Split(options, ",") {
		tag.omitzero = tag.omitzero || option == "omitzero"
		tag.applyOption(option, "extras")
	}
	parseApiStructTag(field, &tag)
	parseDefaultStructTag(field, &tag)
	return tag, true
}

// parseApiStructTag adds the options of a field's `api` tag to tag.
func parseApiStructTag(field reflect.StructField, tag *parsedStructTag) {
	raw, ok := field.Tag.Lookup(apiStructTag)
	if !ok {
		return
	}
	for _, option := range strings.Split(raw, ",") {
		tag.applyOption(option, "extrafields")
	}
}

// parseDefaultStructTag reads a string field's `default` tag: the value sent
// when the field is left zero. Other kinds take no default.
func parseDefaultStructTag(field reflect.StructField, tag *parsedStructTag) {
	if field.Type.Kind() != reflect.String {
		return
	}
	if raw, ok := field.Tag.Lookup(defaultStructTag); ok {
		tag.defaultValue = raw
	}
}

// applyOption sets the flag an option names. extrasOption is the spelling
// that marks the extra-fields map: `extras` in `form` and `json`,
// `extrafields` in `api`.
func (tag *parsedStructTag) applyOption(option string, extrasOption string) {
	switch option {
	case "required":
		tag.required = true
	case "metadata":
		tag.metadata = true
	case extrasOption:
		tag.extras = true
	}
}

// parseFormatStructTag reads a field's `format` tag, such as `date`.
func parseFormatStructTag(field reflect.StructField) (string, bool) {
	return field.Tag.Lookup(formatStructTag)
}
