import csv
import io
import unittest

from arabic_review_report import HEADER, summarize


def fixture(*rows):
    sheet = io.StringIO(newline="")
    writer = csv.writer(sheet)
    writer.writerow(HEADER)
    writer.writerows(rows)
    sheet.seek(0)
    return summarize(sheet)


def row(ident="1", source="catalog", key="scope.label", verdict="ok"):
    return [ident, source, key, "Label, with comma", "Arabic\nexample", "screen", verdict, "", "note"]


class ReviewReportTest(unittest.TestCase):
    def test_counts_quoted_text_and_blank_verdicts(self):
        report = fixture(row(), row("2", "email", "email.subject", ""), row("3", "legal", "note", "change"))
        self.assertTrue(report["parse_complete"])
        self.assertEqual(report["records_seen"], 3)
        self.assertEqual(report["source_counts"], {"catalog": 1, "email": 1, "legal": 1})
        self.assertEqual(report["verdict_counts"], {"ok": 1, "change": 1, "blank": 1})
        self.assertNotIn("Label, with comma", repr(report))

    def test_reports_duplicate_ids_and_keeps_repeated_keys(self):
        report = fixture(row(), row("01"), row("2", "email", "scope.label"))
        self.assertEqual(report["duplicate_id_lines"], [[2, 4]])
        self.assertEqual(report["repeated_catalog_key_lines"], [[2, 4]])
        self.assertEqual(report["verdict_counts"]["ok"], 3)

    def test_excludes_structurally_bad_rows_from_counts(self):
        report = fixture(row(), row("2") + ["unexpected"], row("3", verdict="other"))
        self.assertEqual(report["malformed_lines"], [4, 6])
        self.assertEqual(report["verdict_counts"]["ok"], 1)
        self.assertEqual(report["records_seen"], 3)

    def test_marks_invalid_header_and_unfinished_record(self):
        self.assertFalse(summarize(io.StringIO("id,copy\n1,Example\n"))["header_valid"])
        report = summarize(io.StringIO(",".join(HEADER) + '\n"unfinished\n'))
        self.assertFalse(report["parse_complete"])
        self.assertEqual(report["csv_error_line"], 2)


if __name__ == "__main__":
    unittest.main()
