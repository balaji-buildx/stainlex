package json

// Option changes how [Marshal] encodes a value.
type Option func(*encOpts)

// WithSkipCompaction stops [Marshal] compacting the output of each [Marshaler] it meets, and copies
// that output as it is. Only a Marshaler that already writes compact JSON, as the SDK's own types do,
// is safe with it; the standard library always compacts.
func WithSkipCompaction(skip bool) Option {
	return func(opts *encOpts) {
		opts.skipCompaction = skip
	}
}

// withOptions returns the options with each Option applied in order.
func (opts encOpts) withOptions(options []Option) encOpts {
	for _, option := range options {
		option(&opts)
	}
	return opts
}

// appendMarshalerOutput appends a Marshaler's output to dst: as it is when skip-compaction is on,
// else compacted, with HTML escaped if the options ask for it.
func appendMarshalerOutput(dst, src []byte, opts encOpts) ([]byte, error) {
	if opts.skipCompaction {
		return append(dst, src...), nil
	}
	return appendCompact(dst, src, opts.escapeHTML)
}
