package apijson

import (
	"reflect"
	"strings"
)

const apiStructTag = "api"
const jsonStructTag = "json"
const formatStructTag = "format"
const defaultStructTag = "default"

// parsedStructTag is what the `json`, `api` and `default` tags of a field say.
type parsedStructTag struct {
	name         string
	required     bool
	extras       bool
	metadata     bool
	inline       bool
	defaultValue any
}

// parseJSONStructTag reads a field's `json` tag: its name, then its options.
// The `api` and `default` tags are read only beside `json`.
func parseJSONStructTag(field reflect.StructField) (parsedStructTag, bool) {
	raw, ok := field.Tag.Lookup(jsonStructTag)
	if !ok {
		return parsedStructTag{}, false
	}
	name, options, _ := strings.Cut(raw, ",")
	tag := parsedStructTag{name: name}
	for _, option := range strings.Split(options, ",") {
		tag.inline = tag.inline || option == "inline"
		tag.applyOption(option, "extras")
	}
	parseApiStructTag(field, &tag)
	parseDefaultStructTag(field, &tag)
	return tag, true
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

// applyOption sets the flag an option names. extrasOption is the spelling
// that marks the extra-fields map: `extras` in `json`, `extrafields` in `api`.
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
