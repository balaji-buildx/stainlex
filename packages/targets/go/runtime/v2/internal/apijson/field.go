package apijson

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

// IsInvalid reports whether the field's JSON could not be decoded into its
// type.
func (j Field) IsInvalid() bool { return j.status == invalid }

// Raw returns the field's JSON exactly as received.
func (j Field) Raw() string { return j.raw }
