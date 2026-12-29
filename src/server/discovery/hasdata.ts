import { z } from "zod";
import { addressKind } from "../../lib/address-kind";
import { inspectSyntax } from "../verification/schema";
import { assertPublicUrl } from "../network/public-web";
import { canonical, emailPattern } from "./extract";

const organic = z.object({ link: z.string().max(2048), snippet: z.string().max(2000) });
const payload = z.object({ organicResults: z.array(z.unknown()), error: z.never().optional() });
type Hit = { email: string; url: string; excerpt: string };

function candidate(raw: unknown, name: string, domain: string): Hit | undefined {
  const row = organic.safeParse(raw);
  if (!row.success) return;
  let url: URL;
  try {
    url = new URL(row.data.link);
    url.hash = "";
    assertPublicUrl(url, domain);
  } catch { return; }
  const excerpt = row.data.snippet.replace(/\s+/g, " ").trim();
  const addresses = excerpt.match(emailPattern);
  if (!addresses || addresses.length !== 1 || excerpt.split("@").length !== 2) return;
  const parsed = inspectSyntax(addresses[0].replace(/\.+$/, ""));
  if (parsed.status !== "valid" || parsed.domain !== domain || addressKind(parsed.email) === "role") return;
  // Require the name independently of the address, in the same untruncated passage.
  const passage = excerpt.split(/…|\.{3,}/u).find(part => part.includes(addresses[0].replace(/\.+$/, "")));
  if (!passage || !(" " + canonical(passage.replace(emailPattern, " ")) + " ").includes(" " + name + " ")) return;
  const parts = name.split(" ");
  const first = parts[0], last = parts[parts.length - 1];
  const local = parsed.email.split("@")[0].toLowerCase().replace(/[._-]/g, "");
  if (![first + last, first[0] + last, last + first, parts.join("")].includes(local)) return;
  return { email: parsed.email.toLowerCase(), url: url.href, excerpt: passage.trim() };
}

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
      const hit = candidate(row, name, domain);
      if (hit && !matches.some(other => other.url === hit.url && other.email === hit.email)) matches.push(hit);
    }
    return { matches, checked: rows.length, issue: undefined };
  } catch {
    return { matches, checked: 0, issue: signal.aborted ? "HasData lookup stopped or timed out." : "HasData is unavailable." };
  }
}
