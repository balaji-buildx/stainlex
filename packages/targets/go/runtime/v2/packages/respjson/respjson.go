package respjson

// Field is the metadata of one decoded response field: whether the API sent
// it, sent null, or sent a value of an unexpected type, and the raw JSON.
//
// A response struct holds a Field per field in its JSON struct:
//
//	type Account struct {
//		Name    string `json:"name"`
//		Balance int64  `json:"balance"`
//
//		JSON struct {
//			Name    respjson.Field
//			Balance respjson.Field
//		} `json:"-"`
//	}
//
// A Go zero value cannot tell an absent field from a sent zero; [Field.Valid]
// can:
//
//	if !account.JSON.Balance.Valid() {
//		// balance was omitted, null, or not a number
//	}
//
// [Field.Raw] tells the remaining cases apart: it returns [Omitted] for an
// absent field, [Null] for null, and otherwise the JSON as sent. A field whose
// value could not be decoded is not valid, but its Raw is not empty.
type Field struct {
	status
	raw string
}

type status int8

const (
	omitted status = iota
	null
	invalid
	valid
)

// Null is the raw JSON of a field sent as null.
const Null string = "null"

// Omitted is the raw JSON of a field the API did not send.
const Omitted string = ""

// Valid reports whether the field holds a decoded value: false when it was
// omitted, null, or of an unexpected type.
func (j Field) Valid() bool { return j.status == valid }

// Raw returns the field's JSON as the API sent it.
func (j Field) Raw() string {
	if j.status == omitted {
		return Omitted
	}
	return j.raw
}

// NewField records a field the API sent, which is valid unless it is null.
func NewField(raw string) Field {
	if raw == Null {
		return Field{status: null, raw: Null}
	}
	return Field{status: valid, raw: raw}
}

// NewInvalidField records a field whose value could not be decoded.
func NewInvalidField(raw string) Field {
	return Field{status: invalid, raw: raw}
}
