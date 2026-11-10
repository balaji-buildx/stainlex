"""Turns a function, with its overloads, into one callable symbol of the neutral surface model."""
import ast

from surface_ast import inner_text, last_name


SECTION_PASSING = {"posonly": "positional", "normal": "keyword", "kwonly": "keyword", "var": "rest", "kwvar": "rest"}


def argument_entries(fn, drops_receiver):
    """Lists (arg, section, has_default) in call order, without `self` or `cls` when a method has one."""
    a = fn.args
    positional = a.posonlyargs + a.args
    defaults = [None] * (len(positional) - len(a.defaults)) + list(a.defaults)
    entries = [(arg, "posonly" if i < len(a.posonlyargs) else "normal", default is not None)
               for i, (arg, default) in enumerate(zip(positional, defaults))]
    entries += [(a.vararg, "var", False)] if a.vararg else []
    entries += [(arg, "kwonly", default is not None) for arg, default in zip(a.kwonlyargs, a.kw_defaults)]
    entries += [(a.kwarg, "kwvar", False)] if a.kwarg else []
    return entries[1:] if drops_receiver and positional else entries


def signature_text(fn, entries):
    sections = [section for _, section, _ in entries]
    texts = []
    for i, (arg, section, is_defaulted) in enumerate(entries):
        if section == "kwonly" and "var" not in sections and (i == 0 or sections[i - 1] != "kwonly"):
            texts.append("*")
        prefix = {"var": "*", "kwvar": "**"}.get(section, "")
        annotated = f"{arg.arg}: {inner_text(arg.annotation)}" if arg.annotation else arg.arg
        texts.append(prefix + annotated + ((" = ..." if arg.annotation else "=...") if is_defaulted else ""))
        if section == "posonly" and (i + 1 == len(entries) or sections[i + 1] != "posonly"):
            texts.append("/")
    returns = f" -> {inner_text(fn.returns)}" if fn.returns else ""
    return ("async " if isinstance(fn, ast.AsyncFunctionDef) else "") + "(" + ", ".join(texts) + ")" + returns


def decorator_names(fn):
    return {last_name(d.func if isinstance(d, ast.Call) else d) for d in fn.decorator_list}


def signature_defs(defs):
    """The defs that are public signatures: the `@overload` ones, else the last def. An implementation is not public."""
    return [d for d in defs if "overload" in decorator_names(d)] or defs[-1:]


def make_symbol(path, kind, text="", optional=False, nullable=False, parameters=(), return_text=None):
    """A symbol of the neutral model. Python has no type-only or protected names, and a member's owner is set later."""
    return {"path": path, "kind": kind, "typeText": text, "isOptional": optional, "isNullable": nullable,
            "parameters": list(parameters), "returnTypeText": return_text, "isTypeOnly": False, "isProtected": False,
            "owner": None}


def callable_symbol(path, kind, defs, drops_receiver):
    """A callable's symbol: its overloads' text, its parameters merged by name (absent from one overload: optional)."""
    defs = signature_defs(defs)
    all_entries = [argument_entries(fn, drops_receiver) for fn in defs]
    merged = {}
    for entries in all_entries:
        for arg, section, is_defaulted in entries:
            known = merged.setdefault(arg.arg, [SECTION_PASSING[section], is_defaulted, inner_text(arg.annotation) if arg.annotation else ""])
            known[1] = known[1] or is_defaulted
            known[0] = "keyword" if "keyword" in (known[0], SECTION_PASSING[section]) else known[0]
    for name, known in merged.items():
        known[1] = known[1] or any(name not in {e[0].arg for e in entries} for entries in all_entries)
    texts = [signature_text(fn, entries) for fn, entries in zip(defs, all_entries)]
    text = " & ".join(f"({t})" for t in texts) if len(texts) > 1 else texts[0]
    parameters = [{"name": n, "passing": passing, "typeText": annotation, "isOptional": optional}
                  for n, (passing, optional, annotation) in merged.items()]
    returns = (inner_text(defs[0].returns) if defs[0].returns else "") if len(defs) == 1 else None
    return make_symbol(path, kind, text, parameters=parameters, return_text=returns)
