import { z } from "zod";
import { canonical } from "./extract";
import { snippetCandidate } from "./snippet-evidence";

const payload = z.object({ organicResults: z.array(z.unknown()), error: z.never().optional() });
type Hit = NonNullable<ReturnType<typeof snippetCandidate>>;

export async function searchSnippets(fullName: string, domain: string, parent: AbortSignal,
  key: string, request: typeof fetch = fetch) {
  const matches: Hit[] = [];
  const signal = AbortSignal.any([parent, AbortSignal.timeout(6500)]);
  const name = canonical(fullName);
  if (!name.includes(" ")) return { matches, checked: 0, issue: "Enter a first and last name to match snippets." };
  try {
    signal.throwIfAborted();
    const url = new URL("https://api.hasdata.com/scrape/google-light/serp");
    url.searchParams.set("q", 'site:' + domain + ' "' + name + '" "@' + domain + '"');
    const response = await request(url, {
      signal, cache: "no-store", credentials: "omit", redirect: "error",
      headers: { "x-api-key": key, "Content-Type": "application/json", Accept: "application/json" },
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return { matches, checked: 0, issue: [402, 429].includes(response.status)
        ? "HasData’s credit or request limit was reached." : "HasData could not complete this search." };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let size = 0, data = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if ((size += value.byteLength) > 512_000) throw new Error("Response too large");
        data += decoder.decode(value, { stream: true });
      }
    } finally { await reader.cancel(); }
    const rows = payload.parse(JSON.parse(data + decoder.decode())).organicResults.slice(0, 10);
    for (const row of rows) {
      const hit = snippetCandidate(row, name, domain);
      if (hit && !matches.some(other => other.url === hit.url && other.email === hit.email)) matches.push(hit);
    }
    return { matches, checked: rows.length, issue: undefined };
  } catch {
    return { matches, checked: 0, issue: signal.aborted ? "HasData lookup stopped or timed out." : "HasData is unavailable." };
  }
}
