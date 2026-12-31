import { expect, it, vi } from "vitest";
import { runDiscovery } from "../src/server/discovery/engine";
import { PublicWebError, type PublicTransport } from "../src/server/network/public-web";

const person = { fullName: "Alex Morgan", domain: "example.org" };
const hit = { checked: 1, issue: undefined, matches: [{ email: "alex.morgan@example.org", url: "https://example.org/alex", excerpt: "Alex Morgan: alex.morgan@example.org" }] };
const mx = async () => "present" as const;
const transport = (body: string): PublicTransport => async url => ({ url: url.href, status: 200, contentType: "text/html", body });

it("cancels an in-flight company request as soon as an opted-in source supplies a candidate", async () => {
  let aborted = false;
  let entered!: () => void;
  const started = new Promise<void>(resolve => { entered = resolve; });
  const slow: PublicTransport = async (_url, { signal }) => new Promise((_resolve, reject) => {
    const stop = () => { aborted = true; reject(new PublicWebError("timeout")); };
    if (signal.aborted) stop(); else signal.addEventListener("abort", stop, { once: true });
    entered();
  });
  const result = await runDiscovery({ ...person, fast: true, tinyFish: true }, AbortSignal.timeout(5000), {
    transport: slow, mx, tinyFish: async () => { await started; return hit; },
  });
  expect(aborted).toBe(true);
  expect(result.results[0]).toMatchObject({ email: hit.matches[0].email, discoveryMethod: "search_snippet", verificationStatus: "not_checked" });
  expect(result.coverage).toMatchObject({ checkedPages: 0, incomplete: true });
  expect(result.limitations.join(" ")).toContain("Fast search stopped");
});

it("stops after a page-backed named match without fetching extra pages or requiring Crawl4AI", async () => {
  const fetchPage = vi.fn(transport("<article><h2>Alex Morgan</h2><p>alex.morgan@example.org</p></article>"));
  const result = await runDiscovery({ ...person, fast: true }, AbortSignal.timeout(5000), { transport: fetchPage, crawl4ai: true, mx });
  expect(result.results[0].email).toBe(hit.matches[0].email);
  expect(result.coverage).toMatchObject({ attemptedPages: 1, checkedPages: 1, incomplete: true });
  expect(fetchPage).toHaveBeenCalledTimes(1);
});

it("keeps full bounded crawling when fast search is off or when no candidate exists", async () => {
  for (const input of [{ ...person, tinyFish: true }, { ...person, fast: false, tinyFish: true }, { ...person, fast: true }]) {
    const result = await runDiscovery(input, AbortSignal.timeout(5000), { transport: transport("<p>Company information</p>"), mx, tinyFish: async () => hit });
    expect(result.coverage!.checkedPages).toBeGreaterThan(1);
    expect(result.limitations.join(" ")).not.toContain("Fast search stopped");
  }
});

it("does not treat a caller cancellation as a successful fast match", async () => {
  await expect(runDiscovery({ ...person, fast: true }, AbortSignal.abort(), { transport: transport("<p>Company</p>"), mx })).rejects.toMatchObject({ status: 408 });
});
