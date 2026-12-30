import { afterEach, expect, it } from "vitest";
import { MetadataCache, cacheableRobots } from "../src/server/network/discovery-cache";
import { selectCrawlRequest } from "../src/server/network/crawlee-frontier";
import { renderBlocks } from "../src/server/network/crawl4ai";
import { markdownWorkerStats, stopMarkdownWorker } from "../src/server/network/markdown-worker";

afterEach(stopMarkdownWorker);
it("expires metadata, limits capacity and returns isolated values", () => {
  let now = 0;
  const cache = new MetadataCache<string[]>(100, 2, () => now);
  cache.set("one", ["/team"]);
  cache.get("one")!.push("/changed");
  expect(cache.get("one")).toEqual(["/team"]);
  cache.set("two", []); cache.set("three", []);
  expect(cache.get("one")).toBeUndefined();
  now = 100;
  expect(cache.get("two")).toBeUndefined();
  expect(cacheableRobots("# comment with private text\nUser-agent: *\nDisallow: /private")).toBe("User-agent: *\nDisallow: /private");
});
it("selects requests through a fresh Crawlee memory queue without retaining earlier requests", async () => {
  expect(await selectCrawlRequest([{ url: "https://example.org/team", depth: 1 }, { url: "https://example.org/contact", depth: 1 }]))
    .toEqual({ url: "https://example.org/team", depth: 1 });
  expect(await selectCrawlRequest([{ url: "https://example.org/about", depth: 2 }])).toEqual({ url: "https://example.org/about", depth: 2 });
});
it.runIf(process.env.TEST_CRAWL4AI === "true")("reuses the Python worker and restarts it cleanly", async () => {
  const before = markdownWorkerStats().starts;
  const blocks = [{ html: "<p>Hello</p>", visible: "Hello" }];
  expect(await renderBlocks(blocks, AbortSignal.timeout(10000))).toEqual(["Hello"]);
  expect(await renderBlocks(blocks, AbortSignal.timeout(10000))).toEqual(["Hello"]);
  expect(markdownWorkerStats()).toMatchObject({ starts: before + 1, pending: 0 });
  stopMarkdownWorker();
  expect(await renderBlocks(blocks, AbortSignal.timeout(10000))).toEqual(["Hello"]);
  expect(markdownWorkerStats().starts).toBe(before + 2);
}, 30000);
