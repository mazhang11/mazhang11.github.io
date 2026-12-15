#!/usr/bin/env python3
"""Build writings/index.json for the engl1051c portfolio.

Run this yourself after adding or changing writings:

    python3 engl1051c-portfolio/build-writings-index.py

It reads the header (front matter) of every .md file under writings/ and
writes writings/index.json, which the timeline, themes and collections views
load in the browser. It prints only a count, never titles or text.

Recognised header keys (all optional):

    ---
    title: "The title"
    date: 2026-10-03            (also 10/03/2026, October 3, 2026, 3 October 2026)
    themes: [memory, place]     (or a "- item" list, or "memory, place"; also theme / tags)
    collection: letters         (or collections: [...]; defaults to the subfolder name)
    ---
"""

import json
import os
import re
import sys
from datetime import datetime, timezone

HERE = os.path.dirname(os.path.abspath(__file__))
DATE_FORMATS = [
    "%Y-%m-%d", "%Y/%m/%d", "%m/%d/%Y", "%m/%d/%y", "%m-%d-%Y",
    "%B %d, %Y", "%b %d, %Y", "%B %d %Y", "%b %d %Y",
    "%d %B %Y", "%d %b %Y", "%B %Y", "%b %Y", "%Y-%m", "%Y",
]


def unquote(value):
    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
        return value[1:-1]
    return value


def parse_front_matter(text):
    """A small YAML subset: `key: value`, `key: [a, b]`, and `- item` lists."""
    text = text.lstrip("﻿")
    lines = text.splitlines()
    if not lines or lines[0].strip() != "---":
        return {}
    data, key = {}, None
    for line in lines[1:]:
        if line.strip() in ("---", "..."):
            break
        item = re.match(r"^\s*-\s+(.*)$", line)
        if item and key:
            if not isinstance(data.get(key), list):
                data[key] = []
            data[key].append(unquote(item.group(1)))
            continue
        pair = re.match(r"^([A-Za-z_][\w -]*):\s*(.*)$", line)
        if not pair:
            continue
        key = pair.group(1).strip().lower()
        value = pair.group(2).strip()
        if value.startswith("[") and value.endswith("]"):
            data[key] = [unquote(v) for v in value[1:-1].split(",") if v.strip()]
        else:
            data[key] = unquote(value)
    return data


def as_list(value):
    if value is None or value == "":
        return []
    if isinstance(value, list):
        return [v.strip() for v in value if v.strip()]
    return [v.strip() for v in str(value).split(",") if v.strip()]


def sortable_date(value):
    if not value:
        return None
    value = re.sub(r"(\d)(st|nd|rd|th)\b", r"\1", str(value).strip())
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(value, fmt).strftime("%Y-%m-%d")
        except ValueError:
            pass
    return None


def title_from_filename(name):
    stem = os.path.splitext(name)[0]
    return re.sub(r"[-_]+", " ", stem).strip()


def main():
    root = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else os.path.join(HERE, "writings")
    if not os.path.isdir(root):
        sys.exit(f"no writings folder at {root}")

    writings, undated = [], 0
    for folder, dirs, files in os.walk(root):
        dirs[:] = sorted(d for d in dirs if not d.startswith("."))
        for name in sorted(files):
            if not name.lower().endswith(".md"):
                continue
            full = os.path.join(folder, name)
            rel = os.path.relpath(full, root).replace(os.sep, "/")
            with open(full, encoding="utf-8", errors="replace") as fh:
                meta = parse_front_matter(fh.read())

            subfolder = rel.split("/")[0] if "/" in rel else None
            collections = as_list(meta.get("collection") or meta.get("collections"))
            if not collections and subfolder:
                collections = [subfolder]
            date = meta.get("date")
            date = date if isinstance(date, str) else ""
            sort_date = sortable_date(date)
            undated += sort_date is None

            writings.append({
                "path": rel,
                "title": (meta.get("title") if isinstance(meta.get("title"), str) else "") or title_from_filename(name),
                "date": date,
                "sortDate": sort_date,
                "themes": as_list(meta.get("themes") or meta.get("theme") or meta.get("tags")),
                "collections": collections,
            })

    writings.sort(key=lambda w: (w["sortDate"] is None, w["sortDate"] or "", w["title"].lower()))
    out = os.path.join(root, "index.json")
    with open(out, "w", encoding="utf-8") as fh:
        json.dump({
            "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "writings": writings,
        }, fh, ensure_ascii=False, indent=1)

    note = f" ({undated} without a readable date)" if undated else ""
    print(f"indexed {len(writings)} writings{note}")


if __name__ == "__main__":
    main()
