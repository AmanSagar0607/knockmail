# Google snippet lookup · tutorial companion

Run from this folder with Python 3.10 or newer. The offline walkthrough uses fictional data and no credits.

1. Inspect sample.json. Only organic snippets with HTTPS source links on the supplied domain or a subdomain qualify. The email domain must match exactly.
2. Run the three examples below, using a new output filename on each run.
3. Compare the saved CSVs. A name candidate requires the full name in the snippet, a single address and a compatible local part such as first.last or first initial plus last. No address is generated. The rule can miss legitimate matches or confuse namesakes.
4. Review the source before relying on a result. The timestamp describes processing time. Source pages and mailboxes are never checked by this script.

```sh
python lookup.py --fixture sample.json --domain example.org --output domains.csv
python lookup.py --fixture sample.json --domain example.org --name "Alex Morgan" --output person.csv
python lookup.py --fixture sample.json --csv sample.csv --output results.csv
python -B -m unittest
```

For live use, set HASDATA_API_KEY in the process environment and omit --fixture. See the [HasData Google SERP quickstart](https://docs.hasdata.com/apis/google-serp-api/quickstart). Each distinct lookup sends the domain and optional name to HasData for Google search and consumes API credits. Use approved public business domains. Export DISCOVERY_BLOCKED_DOMAINS as a comma-separated list to suppress domains and subdomains. This standalone CLI does not read KnockMail's environment files, database or account quotas.

CSV input takes up to 20 rows with the header name,domain. Leave the name blank for domain-only extraction. One results page per unique query, no retries. Provider errors stop further requests and produce a nonzero exit. Keep saved CSVs private and delete them when no longer needed.
