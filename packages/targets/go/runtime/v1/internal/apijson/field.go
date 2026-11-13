package apijson

import "reflect"

// status is how a field of a decoded response was found in the JSON, from
// least to most present.
type status uint8

const (
	missing status = iota
	null
	invalid
	valid
)

// Field is the metadata of one field of a decoded response: its raw JSON and
// whether it was missing, null, invalid for its type, or valid.
type Field struct {
	raw    string
	status status
}

// IsNull reports whether the field is null or missing altogether. A field
// whose key is present with a null value is `f.IsNull() && !f.IsMissing()`.
func (j Field) IsNull() bool { return j.status <= null }

// IsMissing reports whether the field's key is absent from the JSON.
func (j Field) IsMissing() bool { return j.status == missing }

// IsInvalid reports whether the field's JSON could not be decoded into its type.
func (j Field) IsInvalid() bool { return j.status == invalid }

// Raw returns the field's JSON exactly as received.
func (j Field) Raw() string { return j.raw }

// fieldFor builds the metadata of a field from its JSON node and whether the
// node was decoded without an error.
func fieldFor(raw string, isNull bool, decoded bool) Field {
	switch {
	case isNull:
		return Field{raw: raw, status: null}
	case decoded:
		return Field{raw: raw, status: valid}
	default:
		return Field{raw: raw, status: invalid}
	}
}

// metadataField finds a field of the JSON metadata struct of the struct that
// holds the field at index under root. It is the zero Value when there is no
// metadata struct or no such field in it.
func metadataField(root reflect.Value, index []int, name string) reflect.Value {
	owner := root.FieldByIndex(index[:len(index)-1])
	if !owner.IsValid() {
		panic("couldn't find encapsulating struct for field " + name)
	}
	metadata := owner.FieldByName("JSON")
	if !metadata.IsValid() {
		return metadata
	}
	return metadata.FieldByName(name)
}
