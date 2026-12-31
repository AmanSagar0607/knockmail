import { expect, it, vi } from "vitest";
import { snippetCandidate } from "../src/server/discovery/snippet-evidence";
import { searchTinyFish } from "../src/server/discovery/tinyfish";

const name = "alex morgan", domain = "example.org";
const snippet = "Alex Morgan: alex.morgan@example.org";
const publicSites = { publicSites: true } as const;

it("accepts explicit work emails on public third-party sites only for expanded sources", () => {
  for (const link of ["https://www.linkedin.com/posts/alex-public-update", "https://conference.org/speakers/alex", "https://github.com/alex"]) {
    expect(snippetCandidate({ link, snippet }, name, domain, publicSites))
      .toMatchObject({ email: "alex.morgan@example.org", url: link, thirdParty: true });
    expect(snippetCandidate({ link, snippet }, name, domain)).toBeUndefined();
  }
  expect(snippetCandidate({ link: "https://team.example.org/alex", snippet }, name, domain, publicSites)?.thirdParty).toBeUndefined();
});

it("uses an exact direct LinkedIn profile owner title without transferring directory or post ownership", () => {
  const row = { link: "https://www.linkedin.com/in/alex-morgan", snippet: "Contact: alex.morgan@example.org" };
  const options = { publicSites: true, title: "Alex Morgan - Technical Recruiter" } as const;
  expect(snippetCandidate(row, name, domain, options)).toMatchObject({ thirdParty: true,
    excerpt: "Profile title: Alex Morgan - Technical Recruiter | Search snippet: Contact: alex.morgan@example.org" });
  for (const title of ["Sam Jones - Technical Recruiter", "Alex Morgan and Sam Jones - Recruiters", "Directory: Alex Morgan"])
    expect(snippetCandidate(row, name, domain, { ...publicSites, title })).toBeUndefined();
  for (const link of ["https://www.linkedin.com/posts/alex", "https://conference.org/in/alex-morgan", "https://linkedin.com.evil.org/in/alex"])
    expect(snippetCandidate({ ...row, link }, name, domain, options)).toBeUndefined();
});

it("rejects private/unsafe URLs, personal or wrong-person emails, and ambiguous snippets", () => {
  for (const link of ["http://public.org/person", "javascript:alert(1)", "https://127.0.0.1/person",
    "https://[::1]/person", "https://internal.local/person", "https://user:pass@public.org/person",
    "https://public.org:444/person", "https://public.org/redirect?url=https://elsewhere.org",
    "https://www.linkedin.com/authwall", "https://www.linkedin.com/messaging"])
    expect(snippetCandidate({ link, snippet }, name, domain, publicSites)).toBeUndefined();
  for (const text of ["Alex Morgan: alex.morgan@gmail.com", "Alex Morgan: sam.jones@example.org",
    "Alex Morgan ... alex.morgan@example.org", "Alex Morgan: alex.morgan@example.org and sam@example.org",
    "Alex Morgan: jobs@example.org", "Alex Morgan: alex.morgan@example.org.evil.net"])
    expect(snippetCandidate({ link: "https://public.org/alex", snippet: text }, name, domain, publicSites)).toBeUndefined();
  expect(snippetCandidate({ link: "https://www.linkedin.com/in/alex?trk=public&utm_source=search", snippet }, name, domain, publicSites)?.url)
    .toBe("https://www.linkedin.com/in/alex");
});

it("requests a broad TinyFish search and preserves third-party attribution", async () => {
  let requested: URL | undefined;
  const result = await searchTinyFish("Alex Morgan", domain, AbortSignal.timeout(5000), "test-key", async url => {
    requested = new URL(String(url));
    return Response.json({ results: [{ url: "https://www.linkedin.com/in/alex-morgan",
      title: "Alex Morgan - Recruiter", snippet: "Email: alex.morgan@example.org" }] });
  });
  expect(requested?.searchParams.has("include_domains")).toBe(false);
  expect(requested?.searchParams.get("query")).toBe('"alex morgan" "@example.org"');
  expect(result).toMatchObject({ checked: 1, matches: [{ email: "alex.morgan@example.org", thirdParty: true }] });
});

it("accepts explicitly published first-name surname-initial addresses with independent full-name context", () => {
  const row = { link: "https://conference.org/speaker", snippet: "Alex Morgan, Recruiting Lead. Contact alexm@example.org." };
  expect(snippetCandidate(row, name, domain, publicSites)).toMatchObject({ email: "alexm@example.org", thirdParty: true });
  expect(snippetCandidate({ ...row, snippet: "Sam Jones, Recruiting Lead. Contact alexm@example.org." }, name, domain, publicSites)).toBeUndefined();
  expect(snippetCandidate(row, name, domain)).toBeUndefined();
});

it("does not count social mentions as additional emails or weaken domain and ambiguity checks", () => {
  const row = { link: "https://slides.example.net/talk", snippet: "Alex Morgan, speaker. @alex_public amorgan@example.org" };
  expect(snippetCandidate(row, name, domain, publicSites)).toMatchObject({ email: "amorgan@example.org" });
  expect(snippetCandidate(row, name, domain)).toBeUndefined();
  for (const text of [
    "Alex Morgan @alex_public amorgan@example.org sam.jones@example.org",
    "Alex Morgan @alex_public amorgan@examplle.org",
    "Alex Morgan @alex_public a*****@example.org",
    "Sam Jones @alex_public amorgan@example.org",
    "Alex Morgan @alex_public amorgan@previous-employer.org",
  ]) expect(snippetCandidate({ ...row, snippet: text }, name, domain, publicSites)).toBeUndefined();
});

it("normalizes complete textual separators while retaining the original published snippet", () => {
  for (const text of ["Alex Morgan: alexm [at] example [dot] org", "Alex Morgan: alexm (at) example (dot) org"]) {
    const hit = snippetCandidate({ link: "https://conference.org/alex", snippet: text }, name, domain, publicSites);
    expect(hit).toMatchObject({ email: "alexm@example.org" });
    expect(hit?.excerpt).toContain(text);
    expect(hit?.excerpt).toContain("Normalized published address: alexm@example.org");
    expect(snippetCandidate({ link: "https://example.org/alex", snippet: text }, name, domain)).toBeUndefined();
  }
  for (const text of ["Alex Morgan: a*** [at] example [dot] org", "Alex Morgan: alexm [at] previous [dot] org",
    "Alex Morgan is at example dot org", "Sam Jones: alexm [at] example [dot] org"])
    expect(snippetCandidate({ link: "https://conference.org/alex", snippet: text }, name, domain, publicSites)).toBeUndefined();
});

it("deduplicates identical mailto occurrences without accepting different people's addresses", () => {
  const row = { link: "https://conference.org/alex", snippet: "Alex Morgan: [alexm@example.org](mailto:alexm@example.org)" };
  expect(snippetCandidate(row, name, domain, publicSites)).toMatchObject({ email: "alexm@example.org" });
  expect(snippetCandidate({ ...row, snippet: row.snippet + " and Sam Jones sam@example.org" }, name, domain, publicSites)).toBeUndefined();
  expect(snippetCandidate({ ...row, snippet: "alexm@example.org ... Alex Morgan alexm@example.org" }, name, domain, publicSites))
    .toMatchObject({ email: "alexm@example.org" });
});

it("uses one bounded fallback for misses and reserves every outgoing request", async () => {
  const request = vi.fn<typeof fetch>().mockImplementation(async url => {
    const query = new URL(String(url));
    return Response.json({ results: query.searchParams.has("exclude_domains") ? [{ url: "https://conference.org/alex",
      snippet: "Alex Morgan: alexm [at] example [dot] org" }] : [] });
  });
  const reserve = vi.fn(() => true);
  const result = await searchTinyFish("Alex Morgan", domain, AbortSignal.timeout(5000), "test-key", request, reserve);
  expect(result).toMatchObject({ requests: 2, checked: 1, matches: [{ email: "alexm@example.org" }] });
  expect(reserve).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenCalledTimes(2);
  expect(new URL(String(request.mock.calls[1][0])).searchParams.get("query")).toBe('"alex morgan" "example" (email OR contact)');
});

it("stops on budget denial and never tries more than two successful empty queries", async () => {
  const request = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ results: [] }));
  const reserve = vi.fn().mockReturnValueOnce(true).mockReturnValueOnce(false);
  expect(await searchTinyFish("Alex Morgan", domain, AbortSignal.timeout(5000), "test-key", request, reserve))
    .toMatchObject({ requests: 1, issue: "The shared TinyFish limit was reached." });
  expect(request).toHaveBeenCalledTimes(1);
  request.mockClear();
  expect(await searchTinyFish("Alex Morgan", domain, AbortSignal.timeout(5000), "test-key", request))
    .toMatchObject({ requests: 2, checked: 0, matches: [] });
  expect(request).toHaveBeenCalledTimes(2);
});


it("retains author context across truncated LinkedIn posts only with an explicit named contact reference", () => {
  const row = { link: "https://www.linkedin.com/posts/alexmorgan1_hiring-activity-123", snippet: "Alex Morgan's Post. View profile for Alex Morgan. Alex ... Contact Alex (amorgan@example.org) to join the team." };
  const options = { publicSites: true, title: "#hiring | Alex Morgan" } as const;
  expect(snippetCandidate(row, name, domain, options)).toMatchObject({ email: "amorgan@example.org" });
  expect(snippetCandidate(row, name, domain, options)?.excerpt).toContain(row.snippet);
  for (const changed of [
    { ...row, link: "https://www.linkedin.com/posts/samjones_hiring-activity-123" },
    { ...row, link: "https://directory.org/posts/alexmorgan1_hiring-activity-123" },
    { ...row, snippet: row.snippet.replace("Contact Alex", "Contact Sam") },
    { ...row, snippet: "Contact Alex (amorgan@example.org)" },
    { ...row, snippet: row.snippet.replace("amorgan@example.org", "sjones@example.org") },
    { ...row, snippet: row.snippet + " Sam Jones sam@example.org" },
  ]) expect(snippetCandidate(changed, name, domain, options)).toBeUndefined();
  expect(snippetCandidate(row, name, domain, { ...options, title: "Sam Jones posted this" })).toBeUndefined();
  expect(snippetCandidate({ ...row, link: "https://example.org/post" }, name, domain)).toBeUndefined();
});

it("accepts a published truncated surname only with direct adjacent full-name association", () => {
  const row = { link: "https://www.linkedin.com/posts/sam_hiring", snippet: "... contact our recruiter, Alex Morgansen at amorgan@example.org. Apply today." };
  expect(snippetCandidate(row, "alex morgansen", domain, publicSites)).toMatchObject({ email: "amorgan@example.org" });
  for (const text of ["Alex Morgansen is recruiting. Sam Jones at amorgan@example.org", "Alex Morgansen ... at amorgan@example.org", "Alex Morgansen at am@example.org", "Alex Morgansen at amorgax@example.org", "Sam Jones at amorgan@example.org"])
    expect(snippetCandidate({ ...row, snippet: text }, "alex morgansen", domain, publicSites)).toBeUndefined();
  expect(snippetCandidate({ ...row, link: "https://example.org/post" }, "alex morgansen", domain)).toBeUndefined();
});
