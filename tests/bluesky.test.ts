import { expect, it, vi } from "vitest";
import { searchBluesky } from "../src/server/discovery/bluesky";
import { snippetCandidate } from "../src/server/discovery/snippet-evidence";
import { runDiscovery } from "../src/server/discovery/engine";
import { PublicWebError } from "../src/server/network/public-web";

const person = { fullName: "Alex Morgan", domain: "example.org" };
const profile = { handle: "alex.bsky.social", displayName: "Alex Morgan", description: "Recruiting. Email alexm@example.org" };
const signal = () => AbortSignal.timeout(5000);

it("reads only the public fixed endpoint with no credentials and preserves bio provenance", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ actors: [profile] }));
  const result = await searchBluesky(person.fullName, person.domain, signal(), request);
  expect(result).toMatchObject({ provider: "Bluesky", checked: 1, status: "checked", matches: [{ email: "alexm@example.org", url: "https://bsky.app/profile/alex.bsky.social", thirdParty: true }] });
  const [url, settings] = request.mock.calls[0];
  expect(new URL(String(url)).origin).toBe("https://public.api.bsky.app");
  expect(new URL(String(url)).searchParams.get("limit")).toBe("10");
  expect(new URL(String(url)).searchParams.get("q")).toBe('"alex morgan"');
  expect(settings).toMatchObject({ credentials: "omit", redirect: "error", cache: "no-store" });
  expect(settings?.headers).not.toHaveProperty("Authorization");
  expect(request).toHaveBeenCalledTimes(1);
});

it("rejects namesakes, personal/wrong-domain/masked/multiple addresses and visibility labels", async () => {
  const actors = [
    { ...profile, displayName: "Sam Jones" },
    { ...profile, description: "alexm@gmail.com" },
    { ...profile, description: "a***@example.org" },
    { ...profile, description: "alexm@example.org sam@example.org" },
    { ...profile, description: "sam.jones@example.org" },
    { ...profile, labels: [{ val: "!no-unauthenticated" }] },
    { ...profile, handle: "evil.org/path" },
    { ...profile, description: undefined },
    { displayName: "Alex Morgan" },
  ];
  const result = await searchBluesky(person.fullName, person.domain, signal(), async () => Response.json({ actors }));
  expect(result.matches).toEqual([]);
  expect(result.checked).toBe(9);
  expect(Object.values(result.skipped).reduce((a, b) => a + b, 0)).toBe(9);
});

it("bounds results and response bytes, marks pagination partial, and never retries failures", async () => {
  const result = await searchBluesky(person.fullName, person.domain, signal(), async () => Response.json({ actors: Array(11).fill(profile), cursor: "next" }));
  expect(result).toMatchObject({ checked: 10, status: "partial" });
  expect(result.matches).toHaveLength(1);
  for (const response of [new Response(null, { status: 429 }), Response.json({ actors: "bad" }), new Response("x".repeat(128001))]) {
    const request = vi.fn<typeof fetch>().mockResolvedValue(response);
    expect(await searchBluesky(person.fullName, person.domain, signal(), request)).toMatchObject({ status: "unavailable", matches: [] });
    expect(request).toHaveBeenCalledTimes(1);
  }
  const request = vi.fn<typeof fetch>().mockImplementation(async (_url, init) => { init?.signal?.throwIfAborted(); throw new Error("secret backend detail"); });
  const result2 = await searchBluesky(person.fullName, person.domain, AbortSignal.abort(), request);
  expect(result2.issue).toBe("Bluesky search timed out or stopped.");
});

it("requires separate opt-in and marks public profile evidence without mailbox verification", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ actors: [profile] }));
  const dependencies = { profileFetch: request, transport: async () => { throw new PublicWebError("unavailable"); }, mx: async () => "present" as const };
  await expect(runDiscovery(person, signal(), dependencies)).rejects.toBeDefined();
  expect(request).not.toHaveBeenCalled();
  const result = await runDiscovery({ ...person, bluesky: true }, signal(), dependencies);
  expect(result.profiles).toMatchObject([{ provider: "Bluesky", matched: 1, checked: 1 }]);
  expect(result.results[0]).toMatchObject({ discoveryMethod: "publicly_found", verificationStatus: "not_checked", assessment: { basis: "public_profile" }, evidence: [{ provider: "bluesky", thirdParty: true }] });
});


it("reviews complete bounded biographies without widening HasData snippet limits", async () => {
  const description = "Recruiter. " + "Background. ".repeat(180) + " alexm@example.org";
  const result = await searchBluesky(person.fullName, person.domain, signal(), async () => Response.json({ actors: [{ ...profile, description }] }));
  expect(result.matches).toHaveLength(1);
  expect(snippetCandidate({ link: "https://example.org/alex", snippet: "Alex Morgan " + description }, "alex morgan", person.domain)).toBeUndefined();
});


it("reports an explicitly null public bio as absent rather than a malformed profile", async () => {
  const result = await searchBluesky(person.fullName, person.domain, signal(), async () => Response.json({ actors: [{ ...profile, description: null }] }));
  expect(result).toMatchObject({ matches: [], skipped: { "No public biography": 1 } });
});
