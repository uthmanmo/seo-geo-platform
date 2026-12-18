"""Read-only Arabic review sheet integrity report (no copy or reviewer notes in output)."""

import argparse
import csv
import json
from collections import Counter, defaultdict
from pathlib import Path

HEADER = (
    "id",
    "source",
    "key",
    "english",
    "arabic_now",
    "where_it_appears",
    "verdict (ok / change)",
    "corrected_arabic",
    "notes",
)
SOURCES = {"catalog", "email", "code", "legal"}
DEFAULT_SHEET = Path(__file__).resolve().parents[1] / "docs" / "reviews" / "arabic-review.csv"


def summarize(stream):
    rows = csv.reader(stream, strict=True)
    report = {
        "parse_complete": False,
        "header_valid": False,
        "records_seen": 0,
        "verdict_counts": {},
        "source_counts": {},
        "malformed_lines": [],
        "duplicate_id_lines": [],
        "repeated_catalog_key_lines": [],
        "csv_error_line": None,
    }
    by_id = defaultdict(list)
    by_key = defaultdict(list)
    verdicts = Counter({"ok": 0, "change": 0, "blank": 0})
    sources = Counter()
    try:
        report["header_valid"] = tuple(next(rows, ())) == HEADER
        if not report["header_valid"]:
            return report
        while True:
            line = rows.line_num + 1
            row = next(rows, None)
            if row is None:
                break
            if not row:
                continue
            report["records_seen"] += 1
            if len(row) != len(HEADER):
                report["malformed_lines"].append(line)
                continue
            ident, source, key, _, _, _, verdict, _, _ = row
            canonical_id = ident.lstrip("0")
            if (
                not canonical_id
                or not ident.isascii()
                or not ident.isdecimal()
                or not key.strip()
                or source not in SOURCES
                or verdict not in ("ok", "change", "")
            ):
                report["malformed_lines"].append(line)
                continue
            by_id[canonical_id].append(line)
            if source == "catalog":
                by_key[key].append(line)
            verdicts[verdict or "blank"] += 1
            sources[source] += 1
        report["parse_complete"] = True
    except csv.Error:
        report["csv_error_line"] = rows.line_num
    report["verdict_counts"] = dict(verdicts)
    report["source_counts"] = dict(sources)
    report["duplicate_id_lines"] = sorted(lines for lines in by_id.values() if len(lines) > 1)
    report["repeated_catalog_key_lines"] = sorted(lines for lines in by_key.values() if len(lines) > 1)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sheet", type=Path, default=DEFAULT_SHEET)
    args = parser.parse_args()
    try:
        with args.sheet.open(encoding="utf-8-sig", newline="") as stream:
            report = summarize(stream)
    except (OSError, UnicodeError):
        parser.exit(2, "Cannot read the review sheet as UTF-8 CSV.\n")
    print(json.dumps(report, indent=2, sort_keys=True))
    return int(
        not report["parse_complete"]
        or bool(report["malformed_lines"] or report["duplicate_id_lines"])
    )


if __name__ == "__main__":
    raise SystemExit(main())
