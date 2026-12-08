package apijson

import (
	"errors"
	"reflect"

	"github.com/tidwall/gjson"

	"stainlex.invalid/runtime/packages/param"
)

var apiUnionType = reflect.TypeFor[param.APIUnion]()

// isStructUnion reports whether t is a union written as a struct: one that
// embeds [param.APIUnion], with a field per variant.
func isStructUnion(t reflect.Type) bool {
	if t.Kind() != reflect.Struct {
		return false
	}
	for i := 0; i < t.NumField(); i++ {
		if field := t.Field(i); field.Anonymous && field.Type == apiUnionType {
			return true
		}
	}
	return false
}

// RegisterDiscriminatedUnion records the struct union T as discriminated: the
// value of its key property maps to the type of the variant to decode.
func RegisterDiscriminatedUnion[T any](key string, mappings map[string]reflect.Type) {
	entry := unionEntry{discriminatorKey: key, variants: []UnionVariant{}}
	for value, variantType := range mappings {
		entry.variants = append(entry.variants, UnionVariant{DiscriminatorValue: value, Type: variantType})
	}
	unionRegistry[reflect.TypeFor[T]()] = entry
}

// structUnionMember is one variant field of a struct union and its decoder.
type structUnionMember struct {
	decode decoderFunc
	field  reflect.StructField
}

// structUnionDecoder decodes a struct union into one of its variant fields.
type structUnionDecoder struct {
	members []structUnionMember
	// discriminated maps each discriminator value to its member, in the order
	// the union was registered with; key is empty when it is not discriminated.
	key            string
	discriminators []any
	discriminated  []structUnionMember
}

func (d *decoderBuilder) newStructUnionDecoder(t reflect.Type) decoderFunc {
	union := &structUnionDecoder{}
	for i := 0; i < t.NumField(); i++ {
		field := t.Field(i)
		if field.Anonymous && field.Type == apiUnionType {
			continue
		}
		union.members = append(union.members, structUnionMember{decode: d.typeDecoder(field.Type), field: field})
	}
	entry, registered := unionRegistry[t]
	if registered {
		union.key = entry.discriminatorKey
	}
	for _, variant := range entry.variants {
		if member, found := union.memberOf(variant.Type); found {
			union.discriminators = append(union.discriminators, variant.DiscriminatorValue)
			union.discriminated = append(union.discriminated, member)
		}
	}
	return union.decode
}

// memberOf finds the variant field that points at the variant type.
func (u *structUnionDecoder) memberOf(variantType reflect.Type) (structUnionMember, bool) {
	for _, member := range u.members {
		if member.field.Type.Elem() == variantType {
			return member, true
		}
	}
	return structUnionMember{}, false
}

func (u *structUnionDecoder) decode(node gjson.Result, value reflect.Value, state *decoderState) error {
	if u.key != "" && node.Type == gjson.JSON {
		discriminator := node.Get(EscapeSJSONKey(u.key)).Value()
		for i, candidate := range u.discriminators {
			if discriminator == candidate {
				member := u.discriminated[i]
				return member.decode(node, value.FieldByIndex(member.field.Index), state)
			}
		}
		return errors.New("apijson: was not able to find discriminated union variant")
	}

	best, bestExactness := u.decodeBestMember(node, value, state.strict)
	if best < 0 {
		return errors.New("apijson: was not able to coerce type as union")
	}
	if guardStrict(state, bestExactness != exact) {
		return errors.New("apijson: was not able to coerce type as union strictly")
	}
	for i, member := range u.members {
		if i != best {
			value.FieldByIndex(member.field.Index).SetZero()
		}
	}
	return nil
}

// decodeBestMember decodes the value into each variant field in place, each
// from a fresh exactness, and returns the index of the most exact, or -1 when
// none decodes. An exact decode ends the search; a tie keeps the earlier
// field. A pointer field is an object variant, so only an object tries it.
func (u *structUnionDecoder) decodeBestMember(node gjson.Result, value reflect.Value, strict bool) (int, exactness) {
	best, bestExactness := -1, loose-1
	for i, member := range u.members {
		if node.Type != gjson.JSON && member.field.Type.Kind() == reflect.Pointer {
			continue
		}
		trial := &decoderState{strict: strict, exactness: exact}
		if member.decode(node, value.FieldByIndex(member.field.Index), trial) != nil {
			continue
		}
		if trial.exactness > bestExactness {
			best, bestExactness = i, trial.exactness
		}
		if bestExactness == exact {
			break
		}
	}
	return best, bestExactness
}

// unionDecoder picks the variant of an interface union that a JSON value
// decodes into.
type unionDecoder struct {
	entry    unionEntry
	decoders []decoderFunc
}

// newUnionDecoder decodes a union by the discriminator when one matches, and
// otherwise much as Pydantic's [smart mode] does: every variant of the JSON's
// type is tried, and the most exact match wins, the first on a tie.
//
// [smart mode]: https://docs.pydantic.dev/latest/concepts/unions/#smart-mode
func (d *decoderBuilder) newUnionDecoder(t reflect.Type) decoderFunc {
	entry, ok := unionRegistry[t]
	if !ok {
		panic("apijson: couldn't find union of type " + t.String() + " in union registry")
	}
	union := unionDecoder{entry: entry}
	for _, variant := range entry.variants {
		union.decoders = append(union.decoders, d.typeDecoder(variant.Type))
	}
	return union.decode
}

func (u unionDecoder) decode(node gjson.Result, value reflect.Value, state *decoderState) error {
	if matched, err := u.decodeDiscriminated(node, value, state); matched {
		return err
	}
	bestExactness := loose - 1
	for index, variant := range u.entry.variants {
		if variant.TypeFilter != node.Type {
			continue
		}
		candidate := reflect.New(variant.Type).Elem()
		trial := &decoderState{strict: state.strict, exactness: exact}
		if u.decoders[index](node, candidate, trial) != nil {
			continue
		}
		if trial.exactness > bestExactness {
			value.Set(candidate)
			bestExactness = trial.exactness
		}
		if bestExactness == exact {
			return nil
		}
	}
	if bestExactness < loose {
		return errors.New("apijson: was not able to coerce type as union")
	}
	if guardStrict(state, bestExactness != exact) {
		return errors.New("apijson: was not able to coerce type as union strictly")
	}
	return nil
}

// decodeDiscriminated decodes the variant whose discriminator value the JSON
// carries, if any, and sets it even when it fails. matched is false when no
// variant's discriminator matches.
func (u unionDecoder) decodeDiscriminated(node gjson.Result, value reflect.Value, state *decoderState) (matched bool, err error) {
	if u.entry.discriminatorKey == "" {
		return false, nil
	}
	discriminator := node.Get(EscapeSJSONKey(u.entry.discriminatorKey)).Value()
	for index, variant := range u.entry.variants {
		if variant.TypeFilter != node.Type || discriminator != variant.DiscriminatorValue {
			continue
		}
		candidate := reflect.New(variant.Type).Elem()
		err = u.decoders[index](node, candidate, state)
		value.Set(candidate)
		return true, err
	}
	return false, nil
}
