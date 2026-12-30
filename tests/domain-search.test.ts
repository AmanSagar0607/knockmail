import { afterEach, describe, expect, it, vi } from "vitest";
import { extractDomainContacts, extractPublicContacts } from "../src/server/discovery/extract";
import { domainSearchSchema } from "../src/server/domain-search/schema";
import { runDomainSearch } from "../src/server/domain-search/engine";
import { type PublicTransport, PublicWebError } from "../src/server/network/public-web";
import { crawlPublicSite } from "../src/server/network/public-site";
import { runDiscovery } from "../src/server/discovery/engine";

afterEach(() => vi.restoreAllMocks());
const extract = (html: string, domain = "example.org") => extractDomainContacts(html, `https://${domain}/contact`, domain);
function fixture(pages: Record<string, string>, policy = "") {
  let clock = 0;
  vi.spyOn(Date, "now").mockImplementation(() => (clock += 2000));
  const calls: string[] = [];
  const transport: PublicTransport = async (url, options) => {
    options.signal.throwIfAborted();
    await options.beforeRequest?.(url);
    calls.push(url.href);
    return {
      url: url.href, status: url.pathname === "/robots.txt" || pages[url.pathname] !== undefined ? 200 : 404,
      contentType: url.pathname === "/robots.txt" ? "text/plain" : url.pathname.endsWith(".xml") ? "application/xml" : "text/html",
      body: url.pathname === "/robots.txt" ? policy : pages[url.pathname] ?? "",
    };
  };
  return { transport, calls };
}

it("uses scoped sitemap entries without treating XML as evidence", async () => {
  const { transport, calls } = fixture({
    "/": "<p>Home</p>",
    "/staff-sitemap.xml": "<urlset><url><loc>https://example.org/people/alex</loc></url>" +
      "<url><loc>https://other.example.org/team</loc></url><url><loc>https://example.org/team/private</loc></url>" +
      "<url><loc>https://example.org/contact/delete</loc></url>skip@example.org</urlset>",
    "/people/alex": "<p>team@example.org</p>",
  }, "User-agent: *\nDisallow: /team/private\nSitemap: https://example.org/staff-sitemap.xml");
  const result = await runDomainSearch("example.org", AbortSignal.timeout(5000), { transport, crawl4ai: true });
  expect(result.results.map(item => item.email)).toEqual(["team@example.org"]);
  expect(result.results[0].evidence[0].url).toBe("https://example.org/people/alex");
  expect(result.sourcesChecked.some(item => item.url.endsWith(".xml"))).toBe(false);
  expect(calls.some(url => /other\.example|private|delete/.test(url))).toBe(false);
});

it.runIf(process.env.TEST_CRAWL4AI === "true")("renders real Markdown with original sources and hidden-content exclusions", async () => {
  const pages = { "/": '<template id="B:1"></template><div hidden id="S:1"><h3>Alex Morgan</h3><p>alex@example.org</p></div><script>$RC("B:1","S:1")</script>' +
    "<p hidden>Alex Morgan <span>hidden</span>@example.org</p><p>Alex Morgan <span>bad</span>@other.org</p>" +
    "<h3>Sam Hill</h3><div>Sam Hill works with Alex Morgan <span>sam</span>@example.org</div>" };
  const result = await runDiscovery({ fullName: "Alex Morgan", domain: "example.org" }, AbortSignal.timeout(18000),
    { transport: fixture(pages).transport, crawl4ai: true, mx: async () => "present" });
  expect(result.results.map(item => item.email)).toEqual(["alex@example.org"]);
  expect(result.results[0].evidence[0].url).toBe("https://example.org/");
  expect(result.results[0].verificationStatus).toBe("not_checked");
  const domain = await runDomainSearch("example.org", AbortSignal.timeout(18000), { transport: fixture(pages).transport, crawl4ai: true });
  expect(domain.results.map(item => item.email)).toEqual(["alex@example.org", "sam@example.org"]);
}, 30000);

describe("domain evidence extraction", () => {
  it("prioritizes discovered staff pages ahead of general contacts", async () => {
    const { transport } = fixture({ "/": "home", "/team": "team", "/contact": "contact", "/people": "people" });
    const seen: string[] = [];
    await crawlPublicSite("example.org", AbortSignal.timeout(5000), {
      pageLimit: 3, depthLimit: 2, transport,
      visit: page => {
        const path = new URL(page.url).pathname;
        seen.push(path);
        return { links: (path === "/" ? ["/team", "/contact"] : path === "/team" ? ["/people"] : [])
          .map(value => "https://example.org" + value) };
      },
    });
    expect(seen).toEqual(["/", "/team", "/people"]);
  });
  it("includes published footer/role addresses and multiple addresses without attributing identities", () => {
    const html = '<footer>Contact <a href="mailto:Support%40Example.ORG">Support team</a> <p>alex@example.org</p></footer><article>sam@example.org pat@example.org</article>';
    const result = extract(html);
    expect(result.contacts.map(item => item.email).sort()).toEqual(["Support@example.org", "alex@example.org", "pat@example.org", "sam@example.org"]);
    expect(extractPublicContacts(html, "https://example.org/", "Alex Morgan", "example.org").contacts).toEqual([]);
  });
  it("preserves local-part case and normalizes IDN domains, including internationalized TLDs", () => {
    expect(extract('<p>Alex@EXAMPLE.ORG Alex@example.org alex@example.org</p>').contacts.map(item => item.email).sort()).toEqual(["Alex@example.org", "alex@example.org"]);
    expect(extract('<p>Support@例子.公司</p>', "xn--fsqu00a.xn--55qx5d").contacts[0]?.email).toBe("Support@xn--fsqu00a.xn--55qx5d");
  });
  it("rejects hidden/script samples, off-domain addresses and malformed or unsupported locals", () => {
    const html = '<script>fake@example.org</script><style>.a{content:"style@example.org"}</style><template>template@example.org</template>'
      + '<div hidden>secret@example.org</div><p aria-hidden="true">hidden@example.org</p><div style="display:none">none@example.org</div>'
      + '<p>wrong@other.org fake@example.org.evil.net x@evil-example.org éalex@example.org a..b@example.org ' + "a".repeat(65) + '@example.org</p>';
    expect(extract(html).contacts).toEqual([]);
  });
  it("returns exact on-domain and subdomain publications and bounds candidates", () => {
    expect(extract('<p>person@mail.example.org</p>').contacts[0]?.email).toBe("person@mail.example.org");
    const result = extract(Array.from({ length: 240 }, (_, i) => `<p>p${i}@example.org</p>`).join(""));
    expect(result.contacts).toHaveLength(26);
    expect(result.contacts.every(item => item.excerpt.length <= 240)).toBe(true);
  });
});

describe("bounded domain search", () => {
  it("follows a second level of public links, deduplicates evidence and keeps mailbox findings unchecked", async () => {
    const site = fixture({
      "/": '<a href="/team">People</a><footer>support@example.org</footer>',
      "/team": '<a href="/team/alex">Profile</a><p>support@example.org</p>',
      "/team/alex": '<article>Alex Morgan <a href="mailto:alex@example.org">Email</a></article>',
    });
    const result = await runDomainSearch("example.org", AbortSignal.timeout(5000), { transport: site.transport, now: () => new Date("2026-12-29T00:00:00Z") });
    expect(result.status).toBe("found");
    expect(result.results).toHaveLength(2);
    const support = result.results.find(item => item.email === "support@example.org")!;
    expect(support.kind).toBe("role");
    expect(support.evidence).toHaveLength(2);
    expect(result.results.find(item => item.email === "alex@example.org")).toMatchObject({ kind: "unclassified", verificationStatus: "not_checked", checks: { syntax: "valid", mailbox: "not_checked" } });
    expect(result.coverage.pagesChecked).toBe(3);
    expect(site.calls.some(url => url.endsWith("/team/alex"))).toBe(true);
    expect(result.results.every(item => item.checkedAt === "2026-12-29T00:00:00.000Z")).toBe(true);
  });
  it("returns a genuine empty result and keeps network/robots failures distinct", async () => {
    const site = fixture({ "/": "<p>No addresses published.</p>", "/team": "<p>Team</p>", "/contact": "<p>Contact form</p>", "/about": "<p>About</p>" });
    expect(await runDomainSearch("example.org", AbortSignal.timeout(5000), site)).toMatchObject({ status: "not_found", results: [], coverage: { pagesChecked: 4, incomplete: false } });
    const blocked = fixture({ "/": "support@example.org" }, "User-agent: *\nDisallow: /");
    await expect(runDomainSearch("example.org", AbortSignal.timeout(5000), blocked)).rejects.toMatchObject({ status: 503 });
    expect(blocked.calls.every(url => url.endsWith("/robots.txt"))).toBe(true);
    await expect(runDomainSearch("example.org", AbortSignal.timeout(5000), { transport: async () => { throw new PublicWebError("unavailable"); } })).rejects.toMatchObject({ status: 503 });
  });
  it("limits returned addresses and pages, without claiming a complete company directory", async () => {
    const links = Array.from({ length: 12 }, (_, i) => `<a href="/team/${i}">People</a>`).join("");
    const contacts = Array.from({ length: 30 }, (_, i) => `<p>person${i}@example.org</p>`).join("");
    const site = fixture({ "/": links + contacts, ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`/team/${i}`, contacts])) });
    const result = await runDomainSearch("example.org", AbortSignal.timeout(5000), site);
    expect(result.results).toHaveLength(25);
    expect(result.coverage).toMatchObject({ pagesAttempted: 8, resultLimitReached: true, incomplete: true, pageLimit: 8 });
    expect(site.calls).toHaveLength(9);
    expect(result.results.every(item => item.evidence.length <= 3)).toBe(true);
  });
  it("supports public www fallback while blocking unsafe candidate links and respecting depth", async () => {
    const site = fixture({ "/contact": "<p>contact@example.org</p>" });
    const result = await runDomainSearch("example.org", AbortSignal.timeout(5000), site);
    expect(result.results[0]?.email).toBe("contact@example.org");
    expect(site.calls).toContain("https://www.example.org/");
    const calls: string[] = [];
    const transport: PublicTransport = async (url, options) => {
      await options.beforeRequest?.(url);
      calls.push(url.href);
      return { url: url.href, status: url.pathname === "/robots.txt" ? 404 : 200, contentType: "text/html", body: "" };
    };
    let tick = 0;
    vi.spyOn(Date, "now").mockImplementation(() => (tick += 2000));
    await crawlPublicSite("example.org", AbortSignal.timeout(5000), { pageLimit: 8, depthLimit: 2, transport, visit: page => ({ links: [
      "https://127.0.0.1/team", "https://other.org/team", "http://example.org/team", "https://example.org/team?q=1",
      new URL(page.url).pathname === "/" ? "https://example.org/team/profile" : new URL(new URL(page.url).pathname + "/deeper", page.url).href,
    ] }) });
    expect(calls.every(url => url.startsWith("https://example.org/"))).toBe(true);
    expect(calls.some(url => url.endsWith("/deeper"))).toBe(true);
    expect(calls.some(url => url.includes("/deeper/deeper"))).toBe(false);
  });
  it("honors cancellation and rejects arbitrary crawl input", async () => {
    const transport = vi.fn();
    await expect(runDomainSearch("example.org", AbortSignal.abort(), { transport })).rejects.toMatchObject({ status: 408 });
    expect(transport).not.toHaveBeenCalled();
    expect(domainSearchSchema.parse({ domain: "https://WWW.Example.org/" }).domain).toBe("example.org");
    for (const domain of ["http://example.org", "127.0.0.1", "example.org/path", "user:pass@example.org", "example.org?email=x", "internal.local"]) expect(domainSearchSchema.safeParse({ domain }).success, domain).toBe(false);
    expect(domainSearchSchema.safeParse({ domain: "example.org", pages: 100 }).success).toBe(false);
  });
});
