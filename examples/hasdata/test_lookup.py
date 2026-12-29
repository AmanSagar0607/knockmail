import csv
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import lookup

HERE = Path(__file__).parent


class LookupTest(unittest.TestCase):
    def test_offline_batch(self):
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / "result.csv"
            with patch("sys.argv", ["lookup", "--csv", str(HERE / "sample.csv"), "--fixture",
                                    str(HERE / "sample.json"), "--output", str(output)]), patch("lookup.search") as api:
                self.assertEqual(lookup.main(), 0)
                api.assert_not_called()
            with output.open(encoding="utf-8") as source:
                rows = list(csv.DictReader(source))
            self.assertEqual([r["status"] for r in rows], ["name_candidate", "no_match"] + ["snippet_found"] * 3)
            self.assertEqual(rows[0]["source_url"], "https://example.org/team")
            self.assertTrue(all(r["mailbox"] == "not_checked" for r in rows))

    def test_ambiguous_and_external(self):
        for snippet in ["Alex Morgan: amorgan@example.org, jobs@example.org",
                        "Alex Morgan: amorgan@example.org.net", "Other: amorgan@example.org"]:
            data = {"organicResults": [{"link": "https://example.org", "snippet": snippet}]}
            self.assertEqual(list(lookup.extract(data, "Alex Morgan", "example.org")), [])

    def test_request(self):
        with patch("lookup.HTTPSConnection") as connection:
            response = connection.return_value.getresponse.return_value
            response.status = 200
            response.read.return_value = json.dumps({"organicResults": []}).encode()
            lookup.search("Alex Morgan", "example.org", "test-key")
            call = connection.return_value.request.call_args
            self.assertIn("site%3Aexample.org", call.args[1])
            self.assertNotIn("test-key", call.args[1])
            self.assertEqual(call.kwargs["headers"]["x-api-key"], "test-key")
