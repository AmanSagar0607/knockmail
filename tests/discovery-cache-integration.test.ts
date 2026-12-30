import { afterEach, expect, it, vi } from "vitest";
vi.mock("../src/server/network/domain-pacing", () => ({ paceDomain: async () => {} }));
import { robotsCache, navigationCache } from "../src/server/network/discovery-cache";
const network = vi.hoisted(() => vi.fn());
vi.mock("../src/server/network/public-web", async original => ({
  ...await original<typeof import("../src/server/network/public-web")>(), createPublicTransport: () => network,
}));
import { crawlPublicSite } from "../src/server/network/public-site";

afterEach(() => { robotsCache.clear(); navigationCache.clear(); vi.restoreAllMocks(); network.mockReset(); });
it("reuses robots and public navigation metadata but fetches page bodies again", async () => {
  let clock = 100000;
  vi.spyOn(Date, "now").mockImplementation(() => clock += 2000);
  const calls: string[] = [];
  network.mockImplementation(async (url: URL, options: { signal: AbortSignal; beforeRequest?: (url: URL) => Promise<void> }) => {
    options.signal.throwIfAborted();
    await options.beforeRequest?.(url);
    calls.push(url.pathname);
    return { url: url.href, status: 200, contentType: url.pathname === "/robots.txt" ? "text/plain" : "text/html",
      body: url.pathname === "/robots.txt" ? "User-agent: *\nDisallow: /private" : "<p>Fresh page</p>" };
  });
  await crawlPublicSite("example.org", AbortSignal.timeout(5000), { pageLimit: 1, depthLimit: 2,
    visit: () => ({ links: ["https://example.org/team"] }) });
  const next = await crawlPublicSite("example.org", AbortSignal.timeout(5000), { pageLimit: 2, depthLimit: 2,
    visit: () => ({ links: [] }) });
  expect(calls.filter(path => path === "/robots.txt")).toHaveLength(1);
  expect(calls.filter(path => path === "/")).toHaveLength(2);
  expect(next.sourcesChecked.map(source => source.url)).toContain("https://example.org/team");
});
