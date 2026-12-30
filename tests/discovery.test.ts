import { afterEach, describe, expect, it, vi } from "vitest";
import { discoverySchema, normalizeDomain } from "../src/server/discovery/schema";
import { extractPublicContacts } from "../src/server/discovery/extract";
import { runDiscovery, checkMx } from "../src/server/discovery/engine";
import { PublicWebError, type PublicTransport } from "../src/server/network/public-web";
const { mxResolver } = vi.hoisted(() => ({ mxResolver: vi.fn() }));
vi.mock("node:dns/promises", async importOriginal => ({
  ...await importOriginal<typeof import("node:dns/promises")>(), resolveMx: mxResolver,
}));

afterEach(() => vi.restoreAllMocks());
const person = { fullName: "Alex Morgan", domain: "example.org" };
const profile = '<article><h2>Alex Morgan</h2><p>Engineering</p><a href="mailto:alex%40example.org">Email Alex</a></article>';
const extract = (html: string, name = person.fullName) => extractPublicContacts(html, "https://example.org/team", name, "example.org");

describe("discovery input and reviewed synthetic evidence", () => {
  it("uses the contact's heading instead of another person's name mentioned in a biography", () => {
    const html = '<div><h6>Alex Morgan Managing Director</h6><p>' + 'Long biography. '.repeat(80) +
      '<a href="mailto:alex@example.org">Email Alex</a></p>' +
      '<h6>Sam Hill Director</h6><p>Sam works with Alex Morgan. <a href="mailto:sam@example.org">Email Sam</a></p></div>';
    expect(extract(html).contacts.map(item => item.email)).toEqual(["alex@example.org"]);
  });
  it("matches only the exact Person's own structured email, without joining adjacent records", () => {
    const html = '<script type="application/ld+json">' + JSON.stringify({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'Person', name: 'Alex Morgan', email: 'alex@example.org' },
      { '@type': 'Person', name: 'Sam Hill', email: 'sam@example.org', description: 'Works with Alex Morgan' },
      { '@type': 'Organization', name: 'Alex Morgan', email: 'other@example.org' },
      { '@type': 'Person', name: 'Alex Morgan', email: 'wrong@other.org' },
    ] }) + '</script>';
    expect(extract(html).contacts).toEqual([{ email: 'alex@example.org', excerpt: 'Structured Person record: Alex Morgan — alex@example.org', engine: 'structured_data' }]);
  });
  it("reports non-public DNS as unavailable instead of a missing contact", async () => {
    const transport: PublicTransport = async () => { throw new PublicWebError("blocked", "non_public_dns"); };
    await expect(runDiscovery(person, AbortSignal.timeout(5000), { transport }))
      .rejects.toMatchObject({ status: 503, message: "The company domain resolved to a non-public network address. Public discovery is unavailable." });
  });
  it("associates only the immediately adjacent name cell with its explicit mailto link", () => {
    const grid = '<div><div>Other Person</div><a href="mailto:other@example.org">Email OP</a>' +
      '<div>Alex Morgan</div> <a href="mailto:alex@example.org">Email AM</a>' +
      '<div>Third Person</div><a href="mailto:third@example.org">Email TP</a></div>';
    expect(extract(grid).contacts).toEqual([{ email: "alex@example.org", excerpt: "Alex Morgan — alex@example.org" }]);
    expect(extract(grid.replace('<div>Alex Morgan</div>', '<div hidden>Alex Morgan</div>')).contacts).toEqual([]);
  });
  it("discovers public team links in responsive menus without exposing hidden contacts", () => {
    const result = extract('<nav hidden><a href="/about-us/meet-the-team/">Team</a><p>Alex Morgan hidden@example.org</p><a href="https://other.org/team">Other</a></nav>');
    expect(result.links).toEqual(["https://example.org/about-us/meet-the-team/"]);
    expect(result.contacts).toEqual([]);
  });
  it("normalizes IDN/HTTPS domains and rejects arbitrary URLs and network destinations", () => {
    expect(normalizeDomain("https://WWW.Example.org/")).toBe("example.org");
    expect(normalizeDomain("bücher.de")).toBe("xn--bcher-kva.de");
    for (const value of ["localhost", "127.0.0.1", "2130706433", "0x7f000001", "[::1]", "http://example.org", "example.org:8443", "user:pass@example.org", "example.org/path", "example.org?url=1", "host.local", "host.test", "example.org."]) {
      expect(normalizeDomain(value), value).toBeNull();
    }
    expect(discoverySchema.safeParse({ ...person, url: "https://evil.example" }).success).toBe(false);
    expect(discoverySchema.safeParse({ fullName: "Alex Morgan", companyName: "Example Co" }).success).toBe(true);
  });
  it("finds a published mailto beside the full name and decodes entities", () => {
    expect(extract(profile).contacts).toEqual([{ email: "alex@example.org", excerpt: "Alex Morgan Engineering Email Alex" }]);
    expect(extract('<article>Alex Morgan <span>alex&#64;example.org</span></article>').contacts[0].email).toBe("alex@example.org");
    expect(extract('<p>Álex Morgan — alex@example.org</p>', "Álex Morgan").contacts).toHaveLength(1);
    expect(extract('<p>李 小明 — li@example.org</p>', "李 小明").contacts).toHaveLength(1);
  });
  it("rejects wrong-person cards, shared page context, generic addresses and off-domain addresses", () => {
    for (const html of [
      '<section><article><h2>Alex Morgan</h2></article><article><h2>Sam River</h2><a href="mailto:sam@example.org">Email</a></article></section>',
      '<div><h2>Alex Morgan</h2><h2>Sam River</h2><p>sam@example.org</p></div>',
      '<div><div><h2>Alex Morgan</h2></div><div><h2>Sam River</h2><p>sam@example.org</p></div></div>',
      '<article>Alex Morgan alex@example.org sam@example.org</article>',
      '<article>Alex Morgan <a href="mailto:info@example.org">Email</a></article>',
      '<article>Alex Morgan alex@different.org</article>',
      '<article>Notalex Morgan alex@example.org</article>',
      '<article>Alex Morgan ' + "a".repeat(65) + '@example.org</article>',
    ]) expect(extract(html).contacts, html).toEqual([]);
  });
  it("ignores hidden markup, scripts, comments and templates and limits links to safe company pages", () => {
    const result = extract(`<script>${profile}</script><template>${profile}</template><!--${profile}--><div hidden>${profile}</div>
      <div aria-hidden="true">${profile}</div><div style="display: none">${profile}</div>
      <a href="/team">Team</a><a href="https://other.org/team">Team</a><a href="/contact?secret=x">Contact</a><a href="/logout">Team</a>`);
    expect(result.contacts).toEqual([]);
    expect(result.links).toEqual(["https://example.org/team"]);
  });
});

function fixtureTransport(pages: Record<string, string>, robots = "") {
  let tick = 0;
  vi.spyOn(Date, "now").mockImplementation(() => (tick += 2000));
  const calls: string[] = [];
  const transport: PublicTransport = async (url, options) => {
    options.signal.throwIfAborted();
    await options.beforeRequest?.(url);
    calls.push(url.pathname);
    return { url: url.href, status: url.pathname === "/robots.txt" || pages[url.pathname] ? 200 : 404,
      contentType: url.pathname === "/robots.txt" ? "text/plain" : url.pathname.endsWith(".xml") ? "application/xml" : "text/html", body: url.pathname === "/robots.txt" ? robots : pages[url.pathname] ?? "" };
  };
  return { transport, calls };
}

describe("bounded discovery engine", () => {
  it("returns source URLs, timestamps and independent MX/mailbox checks without inferring", async () => {
    const fixture = fixtureTransport({ "/": '<a href="/team">Team</a>', "/team": profile });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), {
      transport: fixture.transport, mx: async () => "present", now: () => new Date("2026-12-29T00:00:00Z"),
    });
    expect(result.status).toBe("found");
    expect(result.results[0]).toMatchObject({
      email: "alex@example.org", discoveryMethod: "publicly_found", verificationStatus: "not_checked",
      checks: { syntax: "valid", mx: "present", mailbox: "not_checked" },
      evidence: [{ url: "https://example.org/team", observedAt: "2026-12-29T00:00:00.000Z" }],
    });
    expect(fixture.calls.filter(path => path === "/robots.txt")).toHaveLength(1);
    expect(result.sourcesChecked).toHaveLength(2);
    expect(result.coverage?.skippedPages).toEqual({ "HTTP 404": 2 });
  });
  it("follows navigation to a named profile without attributing navigation addresses", async () => {
    const fixture = fixtureTransport({
      "/": '<nav><a href="/staff">Staff</a><p>Alex Morgan wrong@example.org</p></nav>',
      "/staff": '<a href="/person/42">Alex Morgan</a>',
      "/person/42": profile,
    });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport, mx: async () => "present" });
    expect(result.results).toHaveLength(1);
    expect(result.results[0].evidence[0].url).toBe("https://example.org/person/42");
    expect(result.coverage).toMatchObject({ checkedPages: 3, attemptedPages: 5, incomplete: true });
  });
  it("preserves website evidence if HasData is out of credits", async () => {
    const fixture = fixtureTransport({ "/": profile });
    const result = await runDiscovery({ ...person, hasData: true }, AbortSignal.timeout(5000), {
      transport: fixture.transport, mx: async () => "present",
      snippets: async () => ({ checked: 0, matches: [], issue: "Credit limit reached." }),
    });
    expect(result.results[0].discoveryMethod).toBe("publicly_found");
    expect(result.hasData?.issue).toContain("Credit limit");
    expect(result.coverage?.incomplete).toBe(true);
  });

  it("retains live evidence alongside TinyFish snippets from the same URL", async () => {
    const fixture = fixtureTransport({ "/": profile.replace("alex%40", "alex.morgan%40") });
    const result = await runDiscovery({ ...person, tinyFish: true }, AbortSignal.timeout(5000), {
      transport: fixture.transport, mx: async () => "present",
      tinyFish: async () => ({ checked: 1, matches: [{ email: "alex.morgan@example.org", url: "https://example.org/", excerpt: "Alex Morgan: alex.morgan@example.org" }], issue: undefined }),
    });
    expect(result.tinyFish).toEqual({ checked: 1, matched: 1, issue: undefined });
    expect(result.results[0].discoveryMethod).toBe("publicly_found");
    expect(result.results[0].evidence).toHaveLength(2);
    expect(result.results[0].evidence[1]).toMatchObject({ snippet: true, provider: "tinyfish" });
  });

  it("keeps live results when TinyFish is unavailable", async () => {
    const fixture = fixtureTransport({ "/": profile });
    const result = await runDiscovery({ ...person, tinyFish: true }, AbortSignal.timeout(5000), {
      transport: fixture.transport, mx: async () => "present",
      tinyFish: async () => ({ checked: 0, matches: [], issue: "TinyFish is not configured." }),
    });
    expect(result.results).toHaveLength(1);
    expect(result.tinyFish?.issue).toBe("TinyFish is not configured.");
    expect(result.coverage?.incomplete).toBe(true);
  });

  it("keeps exact public profile matches when company pages and another provider fail", async () => {
    const profileFetch = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      if (String(url).includes("gitlab.com")) return new Response(null, { status: 429 });
      if (String(url).includes("/search/")) return Response.json({ total_count: 3, incomplete_results: false,
        items: ["alex", "other", "wrong"].map(login => ({ login })) });
      return Response.json({ name: String(url).endsWith("wrong") ? "Alex Morgan Jr" : "Alex Morgan",
        email: String(url).endsWith("other") ? "alex@other.org" : "alex@example.org" });
    });
    const result = await runDiscovery({ ...person, publicProfiles: true }, AbortSignal.timeout(5000), {
      profileFetch, transport: async () => { throw new PublicWebError("unavailable"); }, mx: async () => "present",
    });
    expect(result.results).toHaveLength(1);
    expect(result.results[0].evidence.map(item => item.url)).toEqual(["https://github.com/alex"]);
    expect(result.profiles?.[0].skipped).toEqual({ "Full name differs": 1, "Different email domain": 1 });
    expect(result.profiles?.[1].issue).toContain("Rate limit");
    expect(result.profiles?.[1].status).toBe("unavailable");
    expect(result.coverage?.incomplete).toBe(true);
  });
  it("uses only public GitLab addresses and ignores masked and shared contacts", async () => {
    const profileFetch = vi.fn(async (url: Parameters<typeof fetch>[0]) => {
      if (String(url).includes("github.com")) return new Response(null, { status: 403 });
      if (String(url).includes("?")) return Response.json([1, 2, 3].map(id => ({ id, username: "alex" + id, name: "Alex Morgan" })));
      return Response.json({ name: "Alex Morgan", email: "private@example.org",
        public_email: ["", "a***x@example.org", "support@example.org", "alex@example.org"][Number(String(url).slice(-1))] });
    });
    const fixture = fixtureTransport({ "/": profile });
    const result = await runDiscovery({ ...person, publicProfiles: true }, AbortSignal.timeout(5000), {
      profileFetch, transport: fixture.transport, mx: async () => "present",
    });
    expect(result.profiles?.[1].skipped).toEqual({ "Masked address": 1, "Shared address": 1 });
    expect(result.profiles?.[1]).toMatchObject({ matched: 1, checked: 3 });
    expect(result.results.flatMap(item => item.evidence.map(e => e.url))).toContain("https://gitlab.com/alex3");
  });
  it("prioritizes an exact staff slug deep in a sitemap without Python or sending a name query", async () => {
    const fixture = fixtureTransport({
      "/": Array.from({ length: 6 }, (_, i) => '<a href="/team-' + i + '">Team</a>').join(""),
      "/sitemap.xml": "<urlset>" + Array.from({ length: 12 }, (_, i) =>
        "<url><loc>https://example.org/staff/other-" + i + "</loc></url>").join("") +
        "<url><loc>https://example.org/staff/alex-morgan</loc></url></urlset>",
      "/staff/alex-morgan": profile,
    });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport, mx: async () => "present" });
    expect(fixture.calls.slice(0, 4)).toEqual(["/robots.txt", "/", "/sitemap.xml", "/staff/alex-morgan"]);
    expect(result.results[0].evidence.map(item => item.url)).toEqual(["https://example.org/staff/alex-morgan"]);
    expect(result.coverage?.attemptedPages).toBe(5);
  });
  it("requires page evidence even when a sitemap path matches the full name", async () => {
    const fixture = fixtureTransport({
      "/": "<p>Home</p>",
      "/sitemap.xml": "<urlset><url><loc>https://example.org/staff/alex-morgan</loc></url></urlset>",
      "/staff/alex-morgan": "<p>Other Person other@example.org</p>",
    });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport });
    expect(fixture.calls).toContain("/staff/alex-morgan");
    expect(result.results).toEqual([]);
  });
  it("prefers one scoped staff sitemap and checks only its published HTML for evidence", async () => {
    const fixture = fixtureTransport({
      "/": "Home",
      "/sitemap.xml": "<sitemapindex>" + ["https://other.org/team-sitemap.xml", "https://example.org/about/sitemap.xml",
        "https://example.org/admin/team-sitemap.xml", "https://example.org/team-sitemap.xml?token=x",
        "https://example.org/people-sitemap.xml"].map(url => "<sitemap><loc>" + url + "</loc></sitemap>").join("") + "</sitemapindex>",
      "/people-sitemap.xml": "<urlset><url><loc>https://example.org/profiles/alex-morgan</loc></url></urlset>",
      "/profiles/alex-morgan": profile,
    });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport, mx: async () => "present" });
    expect(fixture.calls.filter(path => path.endsWith(".xml"))).toEqual(["/sitemap.xml", "/people-sitemap.xml"]);
    expect(result.results[0].evidence.map(source => source.url)).toEqual(["https://example.org/profiles/alex-morgan"]);
  });
  it("does not spend the crawl budget on a product onboarding sitemap", async () => {
    const fixture = fixtureTransport({
      "/": "Home",
      "/sitemap.xml": "<sitemapindex><sitemap><loc>https://example.org/partners/about/sitemap.xml</loc></sitemap></sitemapindex>",
      "/team": profile,
    });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport, mx: async () => "present" });
    expect(fixture.calls).not.toContain("/partners/about/sitemap.xml");
    expect(result.status).toBe("found");
  });
  it("respects robots exclusions on child maps", async () => {
    const fixture = fixtureTransport({
      "/": "Home",
      "/sitemap.xml": "<sitemapindex><sitemap><loc>https://example.org/team-sitemap.xml</loc></sitemap></sitemapindex>",
    }, "User-agent: *\nDisallow: /team-sitemap.xml");
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport });
    expect(fixture.calls).not.toContain("/team-sitemap.xml");
    expect(result.results).toEqual([]);
  });
  it("checks mail records for the actual email domain", async () => {
    const fixture = fixtureTransport({ "/": "<p>Alex Morgan alex@mail.example.org</p>" });
    const mx = vi.fn(async () => "missing" as const);
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport, mx });
    expect(mx).toHaveBeenCalledWith("mail.example.org", expect.any(AbortSignal));
    expect(result.results[0].checks.mx).toBe("missing");
    expect(result.results[0].verificationStatus).toBe("not_checked");
  });
  it("requests confirmation for company-only input without network access", async () => {
    const transport = vi.fn();
    const result = await runDiscovery({ fullName: "Alex Morgan", companyName: "Example Co", domain: undefined }, new AbortController().signal, { transport });
    expect(result.status).toBe("needs_domain");
    expect(transport).not.toHaveBeenCalled();
  });
  it("honors robots restrictions and does not disguise failed searches as no-result", async () => {
    const fixture = fixtureTransport({ "/": profile }, "User-agent: *\nDisallow: /");
    await expect(runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport })).rejects.toMatchObject({ status: 503 });
    expect(fixture.calls).toEqual(["/robots.txt", "/robots.txt"]);
    await expect(runDiscovery(person, AbortSignal.timeout(5000), { transport: async () => { throw new PublicWebError("unavailable"); } })).rejects.toMatchObject({ status: 503 });
  });
  it("returns a genuine empty result and caps page coverage", async () => {
    const fixture = fixtureTransport({ "/": '<p>No contact listed.</p>' + Array.from({ length: 12 }, (_, i) => `<a href="/team-${i}">Team</a>`).join(""), ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`/team-${i}`, "<p>No contact listed.</p>"])) });
    const result = await runDiscovery(person, AbortSignal.timeout(5000), { transport: fixture.transport });
    expect(result).toMatchObject({ status: "not_found", results: [] });
    expect(result.sourcesChecked).toHaveLength(5);
    expect(fixture.calls).toHaveLength(7);
    expect(result.limitations.some(item => item.includes("five-page"))).toBe(true);
  });
  it("honors cancellation before crawling", async () => {
    const signal = AbortSignal.abort();
    await expect(runDiscovery(person, signal)).rejects.toMatchObject({ status: 408 });
  });
  it("treats null MX as missing and temporary DNS failures as unknown", async () => {
    const resolver = mxResolver;
    resolver.mockResolvedValueOnce([{ priority: 0, exchange: "." }]);
    expect(await checkMx("example.org", new AbortController().signal)).toBe("missing");
    resolver.mockRejectedValueOnce(Object.assign(new Error(), { code: "ESERVFAIL" }));
    expect(await checkMx("example.org", new AbortController().signal)).toBe("unknown");
    resolver.mockRejectedValueOnce(Object.assign(new Error(), { code: "ENODATA" }));
    expect(await checkMx("example.org", new AbortController().signal)).toBe("missing");
  });
});
