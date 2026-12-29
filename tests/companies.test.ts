import { expect, it, vi } from "vitest";
import { lookupCompanies } from "../src/server/discovery/companies";

const claim = (value: unknown) => ({ rank: "normal", mainsnak: { datavalue: { value } } });
const entity = (url: string, type = "Q4830453") => ({
  claims: { P31: [claim({ id: type })], P856: [{ ...claim("https://old.example.org"), qualifiers: { P582: [] } }, claim(url)] },
});
it("keeps distinct organizations and evidence, excluding people, duplicates and suppressed sites", async () => {
  const search = [1,2,3,4,5].map(n => ({ id: "Q" + n, label: "Example " + n }));
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ search }))
    .mockResolvedValueOnce(Response.json({ entities: {
      Q1: entity("https://www.example.org/about"), Q2: entity("http://example.org"),
      Q3: entity("https://blocked.example.com"), Q4: entity("https://person.example.net", "Q5"),
      Q5: entity("https://example.net"),
    } }));
  const result = await lookupCompanies("Example & Co", ["example.com"], new AbortController().signal, request);
  expect(result.candidates.map(item => item.domain)).toEqual(["example.org", "example.net"]);
  expect(result.candidates[0].source).toBe("https://www.wikidata.org/wiki/Q1#P856");
  expect(request.mock.calls).toHaveLength(2);
  for (const [url, options] of request.mock.calls) {
    expect((url as URL).origin).toBe("https://www.wikidata.org");
    expect(options?.redirect).toBe("error");
  }
});
it("keeps upstream failures distinct from no matches and respects cancellation", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null, { status: 429 }));
  await expect(lookupCompanies("Example", [], new AbortController().signal, request)).rejects.toThrow();
  await expect(lookupCompanies("Example", [], AbortSignal.abort(), request)).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(1);
});
