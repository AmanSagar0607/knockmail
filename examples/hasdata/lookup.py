"""Optional HasData Google snippet lookup. Python 3.10+, no dependencies."""
import argparse
import csv
from datetime import datetime, timezone
from html import unescape
from http.client import HTTPSConnection, HTTPException
import json
import os
from pathlib import Path
import re
import time
from urllib.parse import urlencode, urlsplit

DOMAIN = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}")
EMAIL = re.compile(r"(?<![\w.%+'@-])([\w+%'-]+(?:\.[\w+%'-]+)*)@([\w.-]+[a-zA-Z])(?![\w@-]|\.[\w-])", re.ASCII)


def search(name, domain, key):
    query = f'site:{domain} "@{domain}"'
    if name:
        query += f' "{name}"'
    conn = HTTPSConnection("api.hasdata.com", timeout=20)
    try:
        conn.request("GET", "/scrape/google/serp?" + urlencode({"q": query}),
                     headers={"x-api-key": key, "Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise OSError("Provider error")
        body = response.read(2_000_001)
        if len(body) > 2_000_000:
            raise ValueError("Response too large")
        return json.loads(body)
    finally:
        conn.close()


def extract(data, name, domain):
    if not isinstance(data, dict) or not isinstance(data.get("organicResults"), list) or data.get("error"):
        raise ValueError("Unexpected search response")
    seen = set()
    for item in data["organicResults"]:
        if not isinstance(item, dict):
            continue
        link, snippet = item.get("link"), item.get("snippet")
        if not isinstance(link, str) or not isinstance(snippet, str) or "\\" in link:
            continue
        try:
            url = urlsplit(link)
            host = url.hostname or ""
            if url.scheme != "https" or url.username is not None or url.port not in (None, 443):
                continue
        except ValueError:
            continue
        if host != domain and not host.endswith("." + domain):
            continue
        text = " ".join(unescape(snippet).split())
        matches = list(EMAIL.finditer(text))
        if name:
            if len(matches) != 1 or not re.search(r"(?<!\w)" + re.escape(name) + r"(?!\w)", text, re.I):
                continue
            first, *_, last = name.casefold().split()
            local = re.sub(r"[._-]", "", matches[0][1].casefold())
            if local not in {first + last, first[0] + last, last + first}:
                continue
        for match in matches:
            if match[2].lower() != domain or len(match[1]) > 64 or len(match[0]) > 254:
                continue
            pair = (match[1] + "@" + domain, link)
            if pair not in seen:
                seen.add(pair)
                yield pair


def cell(value):
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) else value


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--domain")
    group.add_argument("--csv", type=Path)
    parser.add_argument("--name", default="")
    parser.add_argument("--fixture", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    key = os.getenv("HASDATA_API_KEY")
    if not args.fixture and not key:
        parser.error("Set HASDATA_API_KEY or use --fixture.")
    rows = [[args.name, args.domain]]
    if args.csv:
        with args.csv.open(encoding="utf-8-sig", newline="") as source:
            reader = csv.reader(source)
            if args.name or next(reader, None) != ["name", "domain"]:
                parser.error("Use CSV header name,domain without --name.")
            rows = []
            for row in reader:
                if len(rows) >= 20 or len(row) != 2:
                    parser.error("Use up to 20 rows with two fields each.")
                rows.append(row)
    jobs = list(dict.fromkeys((" ".join(n.split()), d.strip().lower()) for n, d in rows))
    if not jobs:
        parser.error("No input.")
    for name, domain in jobs:
        if len(domain) > 253 or not DOMAIN.fullmatch(domain):
            parser.error("Use a bare company domain.")
        if name and (len(name) > 100 or len(name.split()) < 2 or
                     any(not (c.isalpha() or c in " .'-’") for c in name)):
            parser.error("Supply a full name or leave it blank.")
    fixture = json.loads(args.fixture.read_text(encoding="utf-8")) if args.fixture else None
    blocked = {d.strip().lower() for d in os.getenv("DISCOVERY_BLOCKED_DOMAINS", "").split(",") if d.strip()}
    failed = False
    with args.output.open("x", encoding="utf-8", newline="") as output:
        writer = csv.writer(output)
        writer.writerow(["name", "domain", "status", "email", "source_url", "checked_at", "mailbox", "limitations"])
        for index, (name, domain) in enumerate(jobs):
            pairs = []
            if any(domain == d or domain.endswith("." + d) for d in blocked):
                status = "suppressed"
            elif failed:
                status = "skipped_after_error"
            else:
                try:
                    if index and not args.fixture:
                        time.sleep(1)
                    data = fixture if args.fixture else search(name, domain, key)
                    pairs = list(extract(data, name, domain))
                    status = ("name_candidate" if name else "snippet_found") if pairs else "no_match"
                except (OSError, HTTPException, ValueError):
                    failed = True
                    status = "provider_error"
            checked = datetime.now(timezone.utc).isoformat()
            for email, link in pairs or [("", "")]:
                note = "Offline fixture. " if args.fixture else ""
                note += "Snippet only. Source page, identity and delivery unconfirmed."
                writer.writerow(map(cell, [name, domain, status, email, link, checked, "not_checked", note]))
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
