# -*- coding: utf-8 -*-
"""Phase gate for the stainlex wiki (M3 task 201).

Reads the front matter of every `wiki/02-spec/f*.md` feature page and the index table in
`wiki/02-spec/index.md`, and prints one line per problem:

  1. STATUS MISMATCH  a page's `status` differs from its index row (or a page / row has no partner);
  2. SPECIFIED        a `phase: 1` page is still `specified`;
  3. OPEN CRITERIA    a `phase: 1` page that is not `built` has no `open_in_later_phase` list, or an
                      entry lacks `criterion`, `owner` or `reason`, or names no owner of phase 2 or later.

An owner "names a later phase" when it says `phase N` (N >= 2), or cites an `F<n>` whose own page is
`phase: 2` or later. Milestone names alone (`M3`) never qualify: M3 closes phase 1. An empty list on a
page that is not `built` counts as no list, because a page that is not built must name what is open.

`<feature>-status.md` companion pages (dated notes split from a feature page) carry no status of their
own and are skipped.

Usage: python tools/check-phase-gate.py              check the real wiki; exit 1 on any problem
       python tools/check-phase-gate.py --self-test  run the three fixtures under tools/fixtures/phase-gate/

Standard library only. The new optional front-matter key `open_in_later_phase` is a YAML list:

  open_in_later_phase:
    - criterion: Acceptance 4, output parity against a migrated SDK
      owner: F46, phase 2
      reason: needs `stainlex adopt`
"""
import io
import os
import re
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SPEC = os.path.join(ROOT, "wiki", "02-spec")
FIXTURES = os.path.join(ROOT, "tools", "fixtures", "phase-gate")
OPEN_KEY = "open_in_later_phase"
ENTRY_KEYS = ("criterion", "owner", "reason")
INDEX_ROW = re.compile(r"^\|\s*\*\*F(\d+)\*\*\s*\|\s*\[[^\]]*\]\(([^)]+)\)\s*\|[^|]*\|\s*(\d+)\s*\|\s*([\w-]+)\s*\|")


def unquote(value):
    """Strips one pair of matching quotes from a YAML scalar."""
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


def front_matter(text):
    """Returns the lines between the leading `---` fences, or [] when there is no front matter."""
    lines = text.replace("\r\n", "\n").split("\n")
    if not lines or lines[0].strip() != "---":
        return []
    for end in range(1, len(lines)):
        if lines[end].strip() == "---":
            return lines[1:end]
    return []


def scalar(lines, key):
    """Returns the unquoted value of a top-level `key: value` front-matter line, or None."""
    for line in lines:
        m = re.match(r"^%s:\s*(.*)$" % key, line)
        if m:
            return unquote(m.group(1))
    return None


def parse_open_list(lines):
    """Parses `open_in_later_phase` from front-matter lines.

    Returns None when the key is absent (or not a list), else a list of dicts (empty for `[]`)."""
    for i, line in enumerate(lines):
        m = re.match(r"^%s:\s*(.*)$" % OPEN_KEY, line)
        if not m:
            continue
        if m.group(1).strip():
            return [] if m.group(1).strip() == "[]" else None
        entries = []
        for item in lines[i + 1:]:
            if item.strip() and not item.startswith((" ", "\t")):
                break
            kv = re.match(r"^\s*(- )?\s*([A-Za-z_]+):\s*(.*)$", item)
            if not kv:
                continue
            if kv.group(1):
                entries.append({})
            if entries:
                entries[-1][kv.group(2)] = unquote(kv.group(3))
        return entries
    return None


def load_pages(directory, ext):
    """Maps file name to {id, status, phase, open} for every `f*` feature page in a directory."""
    pages = {}
    for name in sorted(os.listdir(directory)):
        if not (name.startswith("f") and name.endswith(ext)) or name.endswith("-status" + ext):
            continue
        fm = front_matter(io.open(os.path.join(directory, name), encoding="utf-8").read())
        pages[name] = {"id": scalar(fm, "id"), "status": scalar(fm, "status"),
                       "phase": scalar(fm, "phase"), "open": parse_open_list(fm)}
    return pages


def load_index(path):
    """Maps page file name to (feature number, status) from the index table rows."""
    rows = {}
    for line in io.open(path, encoding="utf-8").read().split("\n"):
        m = INDEX_ROW.match(line)
        if m:
            rows[m.group(2)] = (m.group(1), m.group(4))
    return rows


def names_later_phase(owner, pages):
    """True when an owner cell names `phase N` (N >= 2) or an F-page of phase 2 or later."""
    if any(int(n) >= 2 for n in re.findall(r"\bphase\s*(\d+)\b", owner, re.I)):
        return True
    later = {p["id"] for p in pages.values() if (p["phase"] or "").isdigit() and int(p["phase"]) >= 2}
    return any("F" + n in later for n in re.findall(r"\bF(\d+)\b", owner))


def check_open_entries(name, page, pages):
    """Problems of one non-built phase 1 page's `open_in_later_phase` list."""
    if not page["open"]:
        return ["%s: OPEN CRITERIA  status %s but no `%s` list" % (name, page["status"], OPEN_KEY)]
    problems = []
    for n, entry in enumerate(page["open"], 1):
        missing = [k for k in ENTRY_KEYS if not entry.get(k)]
        if missing:
            problems.append("%s: OPEN CRITERIA  entry %d lacks %s" % (name, n, ", ".join(missing)))
        elif not names_later_phase(entry["owner"], pages):
            problems.append("%s: OPEN CRITERIA  entry %d owner %r names no owner of phase 2 or later"
                            % (name, n, entry["owner"]))
    return problems


def check(directory, index_path, ext=".md"):
    """Runs the three checks and returns the problem lines."""
    pages = load_pages(directory, ext)
    rows = load_index(index_path)
    problems = []
    for name, page in pages.items():
        row = rows.get(name)
        if row is None:
            problems.append("%s: STATUS MISMATCH  no index row" % name)
        elif row[1] != page["status"]:
            problems.append("%s: STATUS MISMATCH  page %s, index %s" % (name, page["status"], row[1]))
        if page["phase"] != "1":
            continue
        if page["status"] == "specified":
            problems.append("%s: SPECIFIED  phase 1 page is still specified" % name)
        elif page["status"] != "built":
            problems.extend(check_open_entries(name, page, pages))
    for name in sorted(set(rows) - set(pages)):
        problems.append("%s: STATUS MISMATCH  index row has no page" % name)
    return problems


def self_test():
    """Runs each fixture directory and compares with its expected outcome; returns the exit code."""
    expect = {"pass": None, "status-mismatch": "STATUS MISMATCH", "m3-owner": "names no owner of phase 2"}
    failed = 0
    for case, needle in expect.items():
        d = os.path.join(FIXTURES, case)
        problems = check(d, os.path.join(d, "index.txt"), ".txt")
        ok = (not problems) if needle is None else any(needle in p for p in problems)
        print("  %-16s %s" % (case, "ok" if ok else "FAIL  got %s" % problems))
        failed += 0 if ok else 1
    print("SELF-TEST: %s" % ("PASS" if not failed else "%d case(s) failed" % failed))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv[1:]:
        return self_test()
    problems = check(SPEC, os.path.join(SPEC, "index.md"))
    for line in problems:
        print(line)
    print("RESULT: %s" % ("PASS" if not problems else "%d problem(s)" % len(problems)))
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
