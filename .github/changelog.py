#!/usr/bin/env python3
"""Keep CHANGELOG.md up to date. Every commit to this repository adds one line.

  python .github/changelog.py add "<commit subject>"   add a line under today's date (UTC)
  python .github/changelog.py sync [N]                 add any of the last N commits (default 200)
                                                       whose subject is not in the file yet

Use the commit subject as the changelog line, run `add` before committing and
commit CHANGELOG.md in the same commit. `sync` needs a clone with history.
"""
import datetime
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PATH = os.path.join(ROOT, "CHANGELOG.md")
SKIP = re.compile(r"\s*\[skip ci\]\s*", re.I)


def clean(text):
    return SKIP.sub(" ", text.splitlines()[0] if text else "").strip()


def load():
    with open(PATH, encoding="utf-8") as f:
        return f.read()


def save(text):
    with open(PATH, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def add_entry(text, line, date=None):
    """Return text with `- line` added at the top of the `## date` section."""
    date = date or datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%d")
    bullet = "- " + clean(line)
    head = "## " + date
    lines = text.split("\n")
    if head in lines:
        i = lines.index(head) + 1
        while i < len(lines) and lines[i].strip() == "":
            i += 1
        lines.insert(i, bullet)
    else:
        # first dated section, or end of file
        i = next((n for n, l in enumerate(lines) if re.match(r"## \d{4}-\d{2}-\d{2}$", l)), len(lines))
        lines[i:i] = [head, "", bullet, ""]
    return "\n".join(lines)


def cmd_sync(n):
    out = subprocess.run(
        ["git", "-C", ROOT, "log", "-n", str(n), "--format=%h%x09%cs%x09%s"],
        capture_output=True, text=True, check=True).stdout
    text = load()
    added = 0
    for row in reversed([r for r in out.splitlines() if r]):
        sha, date, subject = row.split("\t", 2)
        subject = clean(subject)
        if subject.startswith("CHANGELOG:") or subject in text or sha in text:
            continue
        text = add_entry(text, f"{subject} (`{sha}`)", date)
        added += 1
    save(text)
    print(f"added {added} line(s)")


def main(argv):
    if len(argv) >= 2 and argv[0] == "add":
        save(add_entry(load(), " ".join(argv[1:])))
    elif argv and argv[0] == "sync":
        cmd_sync(int(argv[1]) if len(argv) > 1 else 200)
    else:
        print(__doc__)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
