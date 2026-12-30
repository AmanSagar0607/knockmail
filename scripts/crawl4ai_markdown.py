"""Local AmanCrawl-style Markdown extraction. No URL fetching or browser."""
import json
import sys
import re

from crawl4ai import DefaultMarkdownGenerator
from bs4 import BeautifulSoup


def convert(blocks):
    if not isinstance(blocks, list) or len(blocks) > 100:
        raise ValueError("Invalid batch")
    generator = DefaultMarkdownGenerator(options={
        "ignore_links": True, "ignore_images": True, "ignore_emphasis": True, "body_width": 0,
    })
    results = []
    for html in blocks:
        full_page = isinstance(html, dict)
        if full_page:
            html = html.get("html", "")
            if not isinstance(html, str) or len(html) > 1048576:
                raise ValueError("Invalid page")
            soup = BeautifulSoup(html, "html.parser")
            # Resolve completed React streamed boundaries without executing scripts.
            for script in soup.find_all("script"):
                for boundary, segment in re.findall(r'\$RC\("(B:[\w-]+)","(S:[\w-]+)"\)', script.get_text()):
                    placeholder = soup.find("template", id=boundary)
                    content = soup.find("div", id=segment)
                    if placeholder is not None and content is not None:
                        content.attrs.pop("hidden", None)
            for tag in list(soup.find_all(True)):
                if tag.attrs is None:
                    continue
                style = str(tag.get("style", "")).replace(" ", "").lower()
                if tag.name in ("script", "style", "template", "noscript", "nav", "footer", "svg") or tag.has_attr("hidden") or tag.has_attr("inert") or tag.get("aria-hidden") == "true" or "display:none" in style or "visibility:hidden" in style:
                    tag.decompose()
            # Keep individual staff cards separate when a site uses plain text names.
            for card in soup.select(".ui-card"):
                marker = soup.new_tag("h6")
                marker.string = "Contact card"
                card.insert_before(marker)
            html = str(soup)
        if not isinstance(html, str) or (not full_page and len(html) > 4096):
            raise ValueError("Invalid block")
        result = generator.generate_markdown(html)
        results.append(result.raw_markdown[:60000] if full_page else " ".join(result.raw_markdown.split())[:1000])
    return results


def main():
    if "--serve" not in sys.argv:
        data = convert(json.loads(sys.stdin.buffer.read(6_000_001)))
        sys.stdout.buffer.write(json.dumps(data).encode("utf-8"))
        return
    for line in sys.stdin.buffer:
        job = None
        try:
            if len(line) > 6_100_000:
                raise ValueError("Oversized job")
            job = json.loads(line)
            response = {"id": job["id"], "lines": convert(job["blocks"])}
        except Exception:
            response = {"id": job.get("id") if isinstance(locals().get("job"), dict) else None, "error": "Conversion failed"}
        sys.stdout.buffer.write(json.dumps(response).encode("utf-8") + b"\n")
        sys.stdout.buffer.flush()
        del job, response, line


if __name__ == "__main__":
    main()
