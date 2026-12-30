import { z } from "zod";
import { canonical } from "./extract";
import { snippetCandidate } from "./snippet-evidence";

const payload = z.object({ results: z.array(z.unknown()), error: z.never().optional() });
const row = z.object({ url: z.string().max(2048), snippet: z.string().max(2000) });

// TinySearch only: no agent/browser runs, retries, wallet operations or paid fallback.
// Operators must supply a Hobby-plan key and check the provider's current allowance.
export async function searchTinyFish(fullName: string, domain: string, parent: AbortSignal,
  key: string, request: typeof fetch = fetch) {
  const matches: NonNullable<ReturnType<typeof snippetCandidate>>[] = [];
  const name = canonical(fullName);
  const signal = AbortSignal.any([parent, AbortSignal.timeout(6500)]);
  if (!name.includes(" ")) return { matches, checked: 0, issue: "Enter a first and last name to match snippets." };
  try {
    signal.throwIfAborted();
    const url = new URL("https://api.search.tinyfish.ai/");
    url.searchParams.set("query", '"' + name + '" "@' + domain + '"');
    url.searchParams.set("include_domains", domain);
    const response = await request(url, {
      signal, cache: "no-store", credentials: "omit", redirect: "error",
      headers: { "X-API-Key": key, Accept: "application/json" },
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return { matches, checked: 0, issue: [402, 429].includes(response.status)
        ? "TinyFish’s allowance or request limit was reached."
        : response.status === 401 ? "TinyFish’s API key was rejected." : "TinyFish could not complete this search." };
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
    const rows = payload.parse(JSON.parse(data + decoder.decode())).results.slice(0, 10);
    for (const raw of rows) {
      const parsed = row.safeParse(raw);
      if (!parsed.success) continue;
      const hit = snippetCandidate({ link: parsed.data.url, snippet: parsed.data.snippet }, name, domain);
      if (hit && !matches.some(other => other.url === hit.url && other.email === hit.email)) matches.push(hit);
    }
    return { matches, checked: rows.length, issue: undefined };
  } catch {
    return { matches, checked: 0, issue: signal.aborted ? "TinyFish lookup stopped or timed out." : "TinyFish is unavailable." };
  }
}
