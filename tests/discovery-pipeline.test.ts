import { afterEach, expect, it, vi } from "vitest";
vi.mock("../src/server/network/crawl4ai", async original => ({
  ...await original<typeof import("../src/server/network/crawl4ai")>(), renderBlocks: vi.fn(),
}));
import { renderBlocks } from "../src/server/network/crawl4ai";
import { crawlPublicSite } from "../src/server/network/public-site";
import { PublicWebError, type PublicTransport } from "../src/server/network/public-web";

afterEach(() => vi.resetAllMocks());

it("converts fetched pages while the next page is still loading", async () => {
  let converted!: () => void;
  const conversion = new Promise<void>(resolve => { converted = resolve; });
  const events: string[] = [];
  vi.mocked(renderBlocks).mockImplementation(async () => {
    events.push("converted"); converted(); return ["# Contact card\nAlex Morgan alex.morgan@example.org"];
  });
  const transport: PublicTransport = async url => {
    if (url.pathname === "/team") { await conversion; events.push("team-loaded"); }
    return { url: url.href, status: 200, contentType: "text/html", body: "<p>Public page</p>" };
  };
  const result = await crawlPublicSite("example.org", AbortSignal.timeout(5000), { pageLimit: 2, depthLimit: 1,
    timeBudgetMs: 2000, crawl4ai: true, profileName: "Alex Morgan", transport,
    visit: page => ({ links: page.engine ? [] : ["https://example.org/team"], preferred: "https://example.org/team" }),
  });
  expect(events.indexOf("converted")).toBeLessThan(events.indexOf("team-loaded"));
  expect(result.sourcesChecked).toHaveLength(2);
  expect(renderBlocks).toHaveBeenCalledTimes(2);
  expect(result.timeBudgetReached).toBe(false);
});

it("ends a slow company fetch at the fast budget and returns explicitly partial coverage", async () => {
  const transport: PublicTransport = async (_url, { signal }) => new Promise((_resolve, reject) => {
    const stop = () => reject(new PublicWebError("timeout"));
    if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
  });
  const result = await crawlPublicSite("example.org", AbortSignal.timeout(5000), { pageLimit: 5, depthLimit: 2,
    timeBudgetMs: 50, transport, visit: () => ({ links: [] }),
  });
  expect(result).toMatchObject({ timeBudgetReached: true, incomplete: true, sourcesChecked: [] });
  expect(result.limitations.join(" ")).toContain("fast company-page time budget");
});

it("does not suppress caller cancellation or retry a failed local conversion", async () => {
  const transport: PublicTransport = async url => ({ url: url.href, status: 200, contentType: "text/html", body: "<p>Public page</p>" });
  await expect(crawlPublicSite("example.org", AbortSignal.abort(), { pageLimit: 2, depthLimit: 1,
    timeBudgetMs: 500, transport, visit: () => ({ links: [] }),
  })).rejects.toMatchObject({ status: 408 });
  vi.mocked(renderBlocks).mockRejectedValue(new Error("Local failure"));
  const result = await crawlPublicSite("example.org", AbortSignal.timeout(5000), { pageLimit: 3, depthLimit: 1,
    timeBudgetMs: 2000, crawl4ai: true, transport, visit: () => ({ links: ["https://example.org/team", "https://example.org/contact"], preferred: "https://example.org/team" }),
  });
  expect(renderBlocks).toHaveBeenCalledTimes(1);
  expect(result.incomplete).toBe(true);
  expect(result.limitations.join(" ")).toContain("Local Markdown extraction was unavailable");
});
