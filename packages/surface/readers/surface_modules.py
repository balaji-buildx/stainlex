"""Finds the package, parses its modules and resolves a public name to what declares it."""
import ast
import os

from surface_ast import flatten, strip


IGNORED_PACKAGES = {"tests", "test", "scripts", "docs", "examples", "benchmarks"}


class Unreadable(Exception):
    """A file or the package cannot be read; `path` is relative to the SDK directory, or empty."""

    def __init__(self, path, line, message):
        super().__init__(message)
        self.path, self.line = path, line


class Decl:
    """What a public name resolves to: kind is class, func, module, assign or external."""

    def __init__(self, kind, module, name, node=None, annotation=None):
        self.kind, self.module, self.name, self.node, self.annotation = kind, module, name, node, annotation

    def identity(self):
        dotted = ".".join(self.module.parts)
        return "module:" + dotted if self.kind == "module" else dotted + ":" + self.name

    def declared_name(self):
        return self.module.parts[-1] if self.kind == "module" else self.name.rsplit(".", 1)[-1]


class Module:
    def __init__(self, package, parts, path, is_package):
        self.parts, self.is_package, self.scope, self.stars, self.all_names = parts, is_package, {}, [], None
        self.star_lines = {}
        relative = self.file = os.path.relpath(path, package.base).replace(os.sep, "/")
        try:
            with open(path, "rb") as handle:
                tree = ast.parse(handle.read(), filename=relative)
        except SyntaxError as error:
            raise Unreadable(relative, error.lineno or 0, f"{error.msg} ({relative}:{error.lineno})") from error
        for statement in flatten(tree.body):
            self.bind(package, statement)

    def target_parts(self, package, statement):
        if statement.level:
            base = self.parts if self.is_package else self.parts[:-1]
            kept = len(base) - (statement.level - 1)
            if kept < 1:
                raise Unreadable(self.file, statement.lineno,
                                 f"{self.file}:{statement.lineno}: a relative import climbs above the package root")
            parts = base[:kept] + tuple((statement.module or "").split(".") if statement.module else ())
        else:
            parts = tuple(statement.module.split("."))
        return parts if parts[0] == package.name else None

    def bind(self, package, statement):
        if isinstance(statement, ast.ClassDef):
            self.scope[statement.name] = ("class", statement)
        elif isinstance(statement, (ast.FunctionDef, ast.AsyncFunctionDef)):
            known = self.scope.get(statement.name)
            self.scope[statement.name] = ("func", (known[1] if known and known[0] == "func" else []) + [statement])
        elif isinstance(statement, ast.ImportFrom):
            target = self.target_parts(package, statement)
            for alias in statement.names:
                if alias.name == "*":
                    if target:
                        self.stars.append(target)
                        self.star_lines[target] = statement.lineno
                else:
                    self.scope[alias.asname or alias.name] = ("from", target, alias.name, statement.module or "", statement.lineno)
        elif isinstance(statement, ast.Import):
            for alias in statement.names:
                parts = tuple(alias.name.split("."))
                if alias.asname:
                    self.scope[alias.asname] = ("import", parts if parts[0] == package.name else None, alias.name, statement.lineno)
        elif isinstance(statement, (ast.Assign, ast.AnnAssign, ast.AugAssign)):
            self.bind_assignment(statement)
        elif hasattr(ast, "TypeAlias") and isinstance(statement, ast.TypeAlias):
            self.scope[statement.name.id] = ("assign", statement.value, "TypeAlias")

    def bind_assignment(self, statement):
        targets = statement.targets if isinstance(statement, ast.Assign) else [statement.target]
        names = [t.id for t in targets if isinstance(t, ast.Name)]
        if "__all__" in names and isinstance(statement.value, (ast.List, ast.Tuple)):
            listed = [e.value for e in statement.value.elts if isinstance(e, ast.Constant) and isinstance(e.value, str)]
            self.all_names = (self.all_names or []) + listed if isinstance(statement, ast.AugAssign) else listed
        elif len(names) == 1 and not isinstance(statement, ast.AugAssign):
            self.scope[names[0]] = ("assign", statement.value, getattr(statement, "annotation", None))


class Package:
    def __init__(self, base):
        self.base, self.modules = base, {}
        self.name, self.root = self.find_package()

    def find_package(self):
        for root in (os.path.join(self.base, "src"), self.base):
            found = sorted(
                n for n in (os.listdir(root) if os.path.isdir(root) else [])
                if n not in IGNORED_PACKAGES and not n.startswith((".", "_")) and os.path.isfile(os.path.join(root, n, "__init__.py"))
            )
            if len(found) == 1:
                return found[0], root
            if found:
                raise Unreadable("", 0, "more than one Python package: " + ", ".join(found))
        raise Unreadable("", 0, "no Python package (a directory holding __init__.py)")

    def load(self, parts):
        if parts not in self.modules:
            stem = os.path.join(self.root, *parts)
            if os.path.isfile(stem + ".py"):
                self.modules[parts] = Module(self, parts, stem + ".py", False)
            elif os.path.isfile(os.path.join(stem, "__init__.py")):
                self.modules[parts] = Module(self, parts, os.path.join(stem, "__init__.py"), True)
            else:
                self.modules[parts] = None
        return self.modules[parts]

    def require(self, importer, parts, line):
        """Loads a module an import names, which must be in the package: a missing one is unreadable."""
        loaded = self.load(parts)
        if loaded is None:
            raise Unreadable(importer.file, line,
                             f"{importer.file}:{line}: imports {'.'.join(parts)}, which the package does not hold")
        return loaded

    def public_names(self, module, seen=()):
        if module.all_names is not None:
            return module.all_names
        names = [n for n, b in module.scope.items() if not n.startswith("_") and not (b[0] in ("from", "import") and b[1] is None)]
        for source in module.stars:
            star = self.require(module, source, module.star_lines[source])
            names += self.public_names(star, seen + (module.parts,)) if star.parts not in seen else []
        return list(dict.fromkeys(names))

    def resolve(self, module, name, seen=()):
        key = (module.parts, name)
        binding = module.scope.get(name)
        if key in seen:
            return None
        seen += (key,)
        if binding is None:
            for source in module.stars:
                star = self.require(module, source, module.star_lines[source])
                if name in self.public_names(star):
                    return self.resolve(star, name, seen)
            submodule = self.load(module.parts + (name,)) if module.is_package else None
            return Decl("module", submodule, name) if submodule else None
        if binding[0] == "class":
            return Decl("class", module, name, binding[1])
        if binding[0] == "func":
            return Decl("func", module, name, binding[1])
        if binding[0] == "from":
            return self.resolve_import(module, binding, seen)
        if binding[0] == "import":
            if binding[1] is None:
                return Decl("external", module, binding[2])
            return Decl("module", self.require(module, binding[1], binding[3]), name)
        return self.resolve_assignment(module, name, binding, seen)

    def resolve_import(self, module, binding, seen):
        _, target_parts, original, module_text, line = binding
        if target_parts is None:
            return Decl("external", module, f"{module_text}.{original}")
        target = self.require(module, target_parts, line)
        in_stars = any(original in self.public_names(self.require(target, s, target.star_lines[s])) for s in target.stars)
        if (target is not module and original in target.scope) or in_stars:
            return self.resolve(target, original, seen)
        submodule = self.load(target_parts + (original,))
        return Decl("module", submodule, original) if submodule else None

    def resolve_assignment(self, module, name, binding, seen):
        value, annotation = binding[1], binding[2]
        aliased = self.resolve_expression(module, value, seen) if value is not None and not annotation else None
        return aliased if aliased and aliased.kind in ("class", "func", "module") else Decl("assign", module, name, value, annotation)

    def resolve_expression(self, module, node, seen=()):
        node, _ = strip(node)
        if isinstance(node, ast.Name):
            return self.resolve(module, node.id, seen)
        base = self.resolve_expression(module, node.value, seen) if isinstance(node, ast.Attribute) else None
        return self.resolve(base.module, node.attr, seen) if base and base.kind == "module" else None
