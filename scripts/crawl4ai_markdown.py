"""Local AmanCrawl-style Markdown extraction. No URL fetching or browser."""
import json
import sys

from crawl4ai import DefaultMarkdownGenerator


def main():
    blocks = json.loads(sys.stdin.buffer.read(512_001))
    if not isinstance(blocks, list) or len(blocks) > 100:
        raise ValueError("Invalid batch")
    generator = DefaultMarkdownGenerator(options={
        "ignore_links": True, "ignore_images": True, "ignore_emphasis": True, "body_width": 0,
    })
    results = []
    for html in blocks:
        if not isinstance(html, str) or len(html) > 4096:
            raise ValueError("Invalid block")
        result = generator.generate_markdown(html)
        results.append(" ".join(result.raw_markdown.split())[:1000])
    sys.stdout.buffer.write(json.dumps(results).encode("utf-8"))


if __name__ == "__main__":
    main()
