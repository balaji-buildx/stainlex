package apijson

import (
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strconv"
	"sync"
	"time"
	"unsafe"

	"github.com/tidwall/gjson"
)

// decoders caches one decoderFunc per decoderEntry.
var decoders sync.Map

var unmarshalerType = reflect.TypeOf((*json.Unmarshaler)(nil)).Elem()

// lenientTimeLayouts are tried in order when a time does not parse in its
// declared format and the decode is not strict.
var lenientTimeLayouts = []string{
	"2006-01-02",
	"2006-01-02T15:04:05Z07:00",
	"2006-01-02T15:04:05Z0700",
	"2006-01-02T15:04:05",
	"2006-01-02 15:04:05Z07:00",
	"2006-01-02 15:04:05Z0700",
	"2006-01-02 15:04:05",
}

// Unmarshal decodes JSON into the value to points at, as [encoding/json.Unmarshal]
// does, and records each field's metadata in the struct's JSON field.
func Unmarshal(raw []byte, to any) error {
	return (&decoderBuilder{dateFormat: time.RFC3339}).unmarshal(raw, to)
}

// UnmarshalRoot is [Unmarshal], except that the root value's own UnmarshalJSON
// method is not called: an UnmarshalJSON method can call it to decode its own
// receiver.
func UnmarshalRoot(raw []byte, to any) error {
	return (&decoderBuilder{dateFormat: time.RFC3339, root: true}).unmarshal(raw, to)
}

// decoderBuilder is the state a decoder is built with: whether the value is the
// root, and the date format the last `format` tag chose.
type decoderBuilder struct {
	root       bool
	dateFormat string
}

// decoderState is the state of one decode: whether it is strict, and how
// exactly the JSON has matched the type so far.
type decoderState struct {
	strict    bool
	exactness exactness
}

// exactness ranks how well a decoded value matched its type. A union decodes
// each variant once and keeps the best match, instead of decoding again with
// a looser rule.
type exactness int8

const (
	// loose: a value was converted to fit, such as a string to an int, or an
	// enum value the SDK does not know.
	loose exactness = iota
	// extras: the value matched, but has fields the type does not declare.
	extras
	// exact: the value matched exactly.
	exact
)

type decoderFunc func(node gjson.Result, value reflect.Value, state *decoderState) error

// decoderField is one struct field to decode: its tag, its decoder, its index
// path, and its Go name, which names its metadata.
type decoderField struct {
	tag    parsedStructTag
	fn     decoderFunc
	idx    []int
	goname string
}

type decoderEntry struct {
	typ        reflect.Type
	dateFormat string
	root       bool
}

func (d *decoderBuilder) unmarshal(raw []byte, to any) error {
	target := reflect.ValueOf(to).Elem()
	if !target.IsValid() {
		return fmt.Errorf("apijson: cannot marshal into invalid value")
	}
	state := &decoderState{strict: false, exactness: exact}
	return d.typeDecoder(target.Type())(gjson.ParseBytes(raw), target, state)
}

// typeDecoder returns the decoder of a type, building it once. A recursive type
// meets its own entry while it is being built, and gets a stand-in that waits
// for the finished decoder.
func (d *decoderBuilder) typeDecoder(t reflect.Type) decoderFunc {
	entry := decoderEntry{typ: t, dateFormat: d.dateFormat, root: d.root}
	if cached, ok := decoders.Load(entry); ok {
		return cached.(decoderFunc)
	}
	built := make(chan struct{})
	var finished decoderFunc
	standIn := decoderFunc(func(node gjson.Result, value reflect.Value, state *decoderState) error {
		<-built
		return finished(node, value, state)
	})
	if cached, loaded := decoders.LoadOrStore(entry, standIn); loaded {
		return cached.(decoderFunc)
	}
	finished = d.newTypeDecoder(t)
	close(built)
	decoders.Store(entry, finished)
	return finished
}

func (d *decoderBuilder) newTypeDecoder(t reflect.Type) decoderFunc {
	if t.ConvertibleTo(timeType) {
		return d.newTimeTypeDecoder(t)
	}
	if custom := d.customDecoder(t); custom != nil {
		return custom
	}
	d.root = false
	if _, isUnion := unionRegistry[t]; isUnion {
		return d.newUnionDecoder(t)
	}
	switch t.Kind() {
	case reflect.Pointer:
		return d.newPointerDecoder(t)
	case reflect.Struct:
		return d.newStructTypeDecoder(t)
	case reflect.Array, reflect.Slice:
		return d.newArrayTypeDecoder(t)
	case reflect.Map:
		return d.newMapDecoder(t)
	case reflect.Interface:
		return decodeInterface
	default:
		return newPrimitiveTypeDecoder(t)
	}
}

// customDecoder returns the decoder that calls a type's own UnmarshalJSON
// method, or nil when the root is decoded or the type has none. A union
// variant's pointer method is skipped, so the union decides.
func (d *decoderBuilder) customDecoder(t reflect.Type) decoderFunc {
	switch {
	case d.root:
		return nil
	case t.Implements(unmarshalerType):
		return func(node gjson.Result, value reflect.Value, _ *decoderState) error {
			if value.Kind() == reflect.Pointer && value.CanSet() {
				value.Set(reflect.New(value.Type().Elem()))
			}
			return value.Interface().(json.Unmarshaler).UnmarshalJSON([]byte(node.Raw))
		}
	case reflect.PointerTo(t).Implements(unmarshalerType):
		if _, isVariant := unionVariants[t]; isVariant {
			return nil
		}
		return func(node gjson.Result, value reflect.Value, _ *decoderState) error {
			return value.Addr().Interface().(json.Unmarshaler).UnmarshalJSON([]byte(node.Raw))
		}
	default:
		return nil
	}
}

func (d *decoderBuilder) newPointerDecoder(t reflect.Type) decoderFunc {
	pointee := t.Elem()
	decodePointee := d.typeDecoder(pointee)
	return func(node gjson.Result, value reflect.Value, state *decoderState) error {
		if !value.IsValid() {
			return fmt.Errorf("apijson: unexpected invalid reflection value %+#v", value)
		}
		fresh := reflect.New(pointee)
		if err := decodePointee(node, fresh.Elem(), state); err != nil {
			return err
		}
		value.Set(fresh)
		return nil
	}
}

// decodeInterface stores the JSON's own Go value in an interface field; a JSON
// null leaves the field as it is.
func decodeInterface(node gjson.Result, value reflect.Value, _ *decoderState) error {
	if !value.IsValid() {
		return fmt.Errorf("apijson: unexpected invalid value %+#v", value)
	}
	if decoded := node.Value(); decoded != nil && value.CanSet() {
		value.Set(reflect.ValueOf(decoded))
	}
	return nil
}

func (d *decoderBuilder) newArrayTypeDecoder(t reflect.Type) decoderFunc {
	decodeItem := d.typeDecoder(t.Elem())
	return func(node gjson.Result, value reflect.Value, state *decoderState) error {
		if !node.IsArray() {
			return fmt.Errorf("apijson: could not deserialize to an array")
		}
		items := node.Array()
		decoded := reflect.MakeSlice(reflect.SliceOf(t.Elem()), len(items), len(items))
		for i, item := range items {
			if err := decodeItem(item, decoded.Index(i), state); err != nil {
				return err
			}
		}
		value.Set(decoded)
		return nil
	}
}

// newMapDecoder decodes an object's entries in order, and stops at the first
// entry that fails; the map is set only when every entry decodes.
func (d *decoderBuilder) newMapDecoder(t reflect.Type) decoderFunc {
	decodeItem := d.typeDecoder(t.Elem())
	return func(node gjson.Result, value reflect.Value, state *decoderState) error {
		decoded := reflect.MakeMapWithSize(t, len(node.Map()))
		var failure error
		node.ForEach(func(key, item gjson.Result) bool {
			failure = decodeMapEntry(decoded, key, item, decodeItem, state)
			return failure == nil
		})
		if failure != nil {
			return failure
		}
		value.Set(decoded)
		return nil
	}
}

// decodeMapEntry decodes one entry into a map. Keys are taken as they are, so
// only a map whose key type is the JSON key's Go type decodes.
func decodeMapEntry(entries reflect.Value, key, item gjson.Result, decodeItem decoderFunc, state *decoderState) error {
	mapKey := reflect.ValueOf(key.Value())
	if !mapKey.IsValid() {
		return fmt.Errorf("apijson: received invalid key type %v", mapKey.String())
	}
	if keyType := entries.Type().Key(); mapKey.Type() != keyType {
		return fmt.Errorf("apijson: expected key type %v but got %v", keyType, mapKey.Type())
	}
	entry := reflect.New(entries.Type().Elem()).Elem()
	if err := decodeItem(item, entry, state); err != nil {
		return err
	}
	entries.SetMapIndex(mapKey, entry)
	return nil
}

func (d *decoderBuilder) newTimeTypeDecoder(t reflect.Type) decoderFunc {
	layout := d.dateFormat
	return func(node gjson.Result, value reflect.Value, state *decoderState) error {
		parsed, err := time.Parse(layout, node.Str)
		if err == nil {
			value.Set(reflect.ValueOf(parsed).Convert(t))
			return nil
		}
		if guardStrict(state, true) {
			return err
		}
		for _, lenient := range lenientTimeLayouts {
			if parsed, err := time.Parse(lenient, node.Str); err == nil {
				value.Set(reflect.ValueOf(parsed).Convert(t))
				return nil
			}
		}
		return fmt.Errorf("unable to leniently parse date-time string: %s", node.Str)
	}
}

// setUnexportedField sets a field that reflection cannot set directly, such as
// the raw JSON of a metadata struct.
func setUnexportedField(field reflect.Value, value interface{}) {
	settable := reflect.NewAt(field.Type(), unsafe.Pointer(field.UnsafeAddr())).Elem()
	settable.Set(reflect.ValueOf(value))
}

// guardStrict reports a mismatch: true when the decode is strict, so the caller
// fails; otherwise it marks the decode loose and lets it go on.
func guardStrict(state *decoderState, mismatch bool) bool {
	if !mismatch {
		return false
	}
	if !state.strict {
		state.exactness = loose
	}
	return state.strict
}

// guardUnknown is guardStrict for an enum value its IsKnown method rejects.
func guardUnknown(state *decoderState, value reflect.Value) bool {
	enum, isEnum := value.Interface().(interface{ IsKnown() bool })
	return guardStrict(state, isEnum && !enum.IsKnown())
}

func canParseAsNumber(text string) bool {
	_, err := strconv.ParseFloat(text, 64)
	return err == nil
}

// unionDecoder picks the variant of a union that a JSON value decodes into.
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

// unionMatch is a variant that decoded a JSON value, and how exactly.
type unionMatch struct {
	decoded   reflect.Value
	exactness exactness
}

func (u unionDecoder) decode(node gjson.Result, value reflect.Value, state *decoderState) error {
	if matched, err := u.decodeDiscriminated(node, value, state); matched {
		return err
	}
	match, found := u.findBestMatch(node, state.strict)
	if !found {
		return errors.New("apijson: was not able to coerce type as union")
	}
	value.Set(match.decoded)
	if guardStrict(state, match.exactness != exact) {
		return errors.New("apijson: was not able to coerce type as union strictly")
	}
	return nil
}

// findBestMatch decodes the value as each variant of its JSON type, each from
// a fresh exactness, and returns the most exact decode: an exact one ends the
// search, and a tie keeps the earlier variant. A variant that fails is passed
// over; found is false when every one fails.
func (u unionDecoder) findBestMatch(node gjson.Result, strict bool) (match unionMatch, found bool) {
	for index, variant := range u.entry.variants {
		if variant.TypeFilter != node.Type {
			continue
		}
		candidate := unionMatch{decoded: reflect.New(variant.Type).Elem()}
		trial := &decoderState{strict: strict, exactness: exact}
		if u.decoders[index](node, candidate.decoded, trial) != nil {
			continue
		}
		candidate.exactness = trial.exactness
		if !found || candidate.exactness > match.exactness {
			match, found = candidate, true
		}
		if match.exactness == exact {
			break
		}
	}
	return match, found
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

// structDecoder is the decoders of a struct's fields: its named fields by JSON
// name, its embedded structs, its extra-fields map and its inline field.
type structDecoder struct {
	fields    map[string]decoderField
	anonymous []decoderField
	extras    *decoderField
	inline    *decoderField
}

// newStructTypeDecoder decodes into a struct's exported fields that have a
// `json` tag, unlike encoding/json, and records each field's metadata.
func (d *decoderBuilder) newStructTypeDecoder(t reflect.Type) decoderFunc {
	plan := &structDecoder{fields: map[string]decoderField{}}
	for i := 0; i < t.NumField(); i++ {
		d.planStructField(plan, t.Field(i), []int{i})
	}
	return plan.decode
}

// planStructField adds one field's decoder to plan. A metadata field is not
// decoded.
func (d *decoderBuilder) planStructField(plan *structDecoder, field reflect.StructField, index []int) {
	if !field.IsExported() {
		return
	}
	if field.Anonymous {
		plan.anonymous = append(plan.anonymous, decoderField{fn: d.typeDecoder(field.Type), idx: index})
		return
	}
	tag, ok := parseJSONStructTag(field)
	switch {
	case !ok:
	case tag.extras:
		plan.extras = &decoderField{tag, d.typeDecoder(field.Type.Elem()), index, field.Name}
	case tag.inline:
		plan.inline = &decoderField{tag, d.typeDecoder(field.Type), index, field.Name}
	case !tag.metadata:
		plan.fields[tag.name] = decoderField{tag, d.formattedDecoder(field), index, field.Name}
	}
}

// formattedDecoder builds a field's decoder under the date format its `format`
// tag names, and leaves the builder's own format as it was.
func (d *decoderBuilder) formattedDecoder(field reflect.StructField) decoderFunc {
	previous := d.dateFormat
	defer func() { d.dateFormat = previous }()
	if format, ok := parseFormatStructTag(field); ok {
		d.dateFormat = dateLayout(format, previous)
	}
	return d.typeDecoder(field.Type)
}

func (plan *structDecoder) decode(node gjson.Result, value reflect.Value, state *decoderState) error {
	if metadata := value.FieldByName("JSON"); metadata.IsValid() {
		if raw := metadata.FieldByName("raw"); raw.IsValid() {
			setUnexportedField(raw, node.Raw)
		}
	}
	for _, embedded := range plan.anonymous {
		// An embedded struct decodes what it can; its error is not the struct's.
		_ = embedded.fn(node, value.FieldByIndex(embedded.idx), state)
	}
	if plan.inline != nil {
		meta, err := decodeMember(plan.inline.fn, node, value.FieldByIndex(plan.inline.idx), state)
		setMetadata(value, plan.inline.idx, plan.inline.goname, meta)
		return err
	}
	var typedExtras reflect.Value
	if plan.extras != nil {
		typedExtras = reflect.MakeMap(value.FieldByIndex(plan.extras.idx).Type())
	}
	untyped := map[string]Field{}
	for name, item := range node.Map() {
		if field, declared := plan.fields[name]; declared {
			// A field that fails to decode is marked invalid; the struct still decodes.
			meta, _ := decodeMember(field.fn, item, value.FieldByIndex(field.idx), state)
			setMetadata(value, field.idx, field.goname, meta)
			continue
		}
		untyped[name] = plan.decodeExtra(name, item, typedExtras, state)
	}
	plan.finishExtras(value, typedExtras, untyped, state)
	return nil
}

// decodeExtra decodes a property the struct does not declare into the typed
// extra-fields map, when the struct has one, and returns its metadata.
func (plan *structDecoder) decodeExtra(name string, item gjson.Result, typedExtras reflect.Value, state *decoderState) Field {
	if plan.extras == nil {
		meta, _ := decodeMember(nil, item, reflect.Value{}, state)
		return meta
	}
	extra := reflect.New(typedExtras.Type().Elem()).Elem()
	meta, _ := decodeMember(plan.extras.fn, item, extra, state)
	typedExtras.SetMapIndex(reflect.ValueOf(name), extra)
	return meta
}

// finishExtras stores the extra fields, and marks a decode that met any as a
// match with extras.
func (plan *structDecoder) finishExtras(value reflect.Value, typedExtras reflect.Value, untyped map[string]Field, state *decoderState) {
	if plan.extras != nil && typedExtras.Len() > 0 {
		value.FieldByIndex(plan.extras.idx).Set(typedExtras)
	}
	if len(untyped) == 0 {
		return
	}
	if state.exactness > extras {
		state.exactness = extras
	}
	if metadata := metadataField(value, []int{-1}, "ExtraFields"); metadata.IsValid() {
		metadata.Set(reflect.ValueOf(untyped))
	}
}

// decodeMember decodes one member into target, unless there is no target or
// the JSON is null, and returns the member's metadata.
func decodeMember(decode decoderFunc, node gjson.Result, target reflect.Value, state *decoderState) (Field, error) {
	isNull := node.Type == gjson.Null
	var err error
	decoded := false
	if target.IsValid() && !isNull {
		err = decode(node, target, state)
		decoded = err == nil
	}
	return fieldFor(node.Raw, isNull, decoded), err
}

// setMetadata stores a field's metadata in its struct's JSON field, when there
// is one.
func setMetadata(value reflect.Value, index []int, name string, meta Field) {
	if metadata := metadataField(value, index, name); metadata.IsValid() {
		metadata.Set(reflect.ValueOf(meta))
	}
}

// primitiveRule decodes one kind of primitive: how the value is set, when the
// JSON is not the kind's own type (a strict decode fails), and when it cannot be
// converted at all (every decode fails).
type primitiveRule struct {
	name       string
	set        func(value reflect.Value, node gjson.Result)
	isInexact  func(node gjson.Result) bool
	isUnusable func(node gjson.Result) bool
}

// isNotNumeric is true for an object or array, or a string that is not a number.
func isNotNumeric(node gjson.Result) bool {
	return node.Type == gjson.JSON || (node.Type == gjson.String && !canParseAsNumber(node.Str))
}

// isNotWholeNumber is true for anything but a JSON number with no fraction.
func isNotWholeNumber(node gjson.Result) bool {
	return node.Type != gjson.Number || node.Num != float64(int(node.Num))
}

var (
	stringRule = primitiveRule{
		name:       "string",
		set:        func(value reflect.Value, node gjson.Result) { value.SetString(node.String()) },
		isInexact:  func(node gjson.Result) bool { return node.Type != gjson.String },
		isUnusable: func(node gjson.Result) bool { return node.Type == gjson.JSON },
	}
	boolRule = primitiveRule{
		name:      "bool",
		set:       func(value reflect.Value, node gjson.Result) { value.SetBool(node.Bool()) },
		isInexact: func(node gjson.Result) bool { return node.Type != gjson.True && node.Type != gjson.False },
		isUnusable: func(node gjson.Result) bool {
			// Raw keeps a string's quotes, so every JSON string is unusable here.
			isBareBool := node.Raw == "true" || node.Raw == "false"
			return (node.Type == gjson.String && !isBareBool) || node.Type == gjson.JSON
		},
	}
	intRule = primitiveRule{
		name:       "int",
		set:        func(value reflect.Value, node gjson.Result) { value.SetInt(node.Int()) },
		isInexact:  isNotWholeNumber,
		isUnusable: isNotNumeric,
	}
	uintRule = primitiveRule{
		name:       "uint",
		set:        func(value reflect.Value, node gjson.Result) { value.SetUint(node.Uint()) },
		isInexact:  func(node gjson.Result) bool { return isNotWholeNumber(node) || node.Num < 0 },
		isUnusable: isNotNumeric,
	}
	floatRule = primitiveRule{
		name:       "float",
		set:        func(value reflect.Value, node gjson.Result) { value.SetFloat(node.Float()) },
		isInexact:  func(node gjson.Result) bool { return node.Type != gjson.Number },
		isUnusable: isNotNumeric,
	}
)

func newPrimitiveTypeDecoder(t reflect.Type) decoderFunc {
	switch t.Kind() {
	case reflect.String:
		return stringRule.decode
	case reflect.Bool:
		return boolRule.decode
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64:
		return intRule.decode
	case reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return uintRule.decode
	case reflect.Float32, reflect.Float64:
		return floatRule.decode
	default:
		return func(gjson.Result, reflect.Value, *decoderState) error {
			return fmt.Errorf("unknown type received at primitive decoder: %s", t.String())
		}
	}
}

// decode sets the value, then checks it: strictly against the kind's JSON type,
// then whether it converts at all, then against the enum's known values.
func (rule primitiveRule) decode(node gjson.Result, value reflect.Value, state *decoderState) error {
	rule.set(value, node)
	if guardStrict(state, rule.isInexact(node)) {
		return fmt.Errorf("apijson: failed to parse %s strictly", rule.name)
	}
	if rule.isUnusable(node) {
		return fmt.Errorf("apijson: failed to parse %s", rule.name)
	}
	if guardUnknown(state, value) {
		return fmt.Errorf("apijson: failed %s enum validation", rule.name)
	}
	return nil
}
