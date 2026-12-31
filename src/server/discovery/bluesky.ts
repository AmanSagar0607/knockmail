import { z } from "zod";
import { canonical } from "./extract";
import { snippetCandidate } from "./snippet-evidence";
import { normalizeDomain } from "./schema";

const payload = z.object({ actors: z.array(z.unknown()), cursor: z.string().optional() });
const actor = z.object({
  handle: z.string().max(253), displayName: z.string().max(640),
  description: z.string().max(2560).nullish(), labels: z.array(z.unknown()).optional(),
});

// One public AppView read. No credentials, posts, account sessions, or user-supplied hosts.
export async function searchBluesky(name: string, domain: string, parent: AbortSignal, request: typeof fetch = fetch) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(4500)]);
  const matches: { email: string; url: string; excerpt: string; thirdParty: true }[] = [];
  const skipped: Record<string, number> = {};
  const skip = (reason: string) => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  let checked = 0;
  try {
    const fullName = canonical(name);
    if (!fullName.includes(" ")) throw new Error("Full name required");
    const url = new URL("https://public.api.bsky.app/xrpc/app.bsky.actor.searchActors");
    url.searchParams.set("q", '"' + fullName + '"'); url.searchParams.set("limit", "10");
    const response = await request(url, { signal, redirect: "error", cache: "no-store", credentials: "omit",
      headers: { Accept: "application/json", "User-Agent": "KnockMail" } });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      return { provider: "Bluesky", checked, matches, skipped, status: "unavailable",
        issue: response.status === 429 ? "Bluesky rate limit reached. Try later." : "Bluesky public search is unavailable." };
    }
    const reader = response.body.getReader(); const decoder = new TextDecoder();
    let size = 0, body = "";
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        if ((size += value.byteLength) > 128_000) throw new Error("Response too large");
        body += decoder.decode(value, { stream: true });
      }
    } finally { await reader.cancel(); }
    const result = payload.parse(JSON.parse(body + decoder.decode()));
    for (const raw of result.actors.slice(0, 10)) {
      checked++;
      const parsed = actor.safeParse(raw);
      if (!parsed.success) { skip("Unsupported profile"); continue; }
      const record = parsed.data;
      if (record.labels?.length) { skip("Moderation or visibility label"); continue; }
      if (canonical(record.displayName) !== fullName) { skip("Full name differs"); continue; }
      if (!/^[a-z0-9.-]+$/i.test(record.handle) || !normalizeDomain(record.handle)) { skip("Unsupported handle"); continue; }
      if (!record.description) { skip("No public biography"); continue; }
      const link = "https://bsky.app/profile/" + record.handle;
      // The API record supplies owner context; the shared matcher still requires a single,
      // explicit exact-domain address with compatible name spelling. Never infer an email.
      const hit = snippetCandidate({ link, snippet: record.displayName + ": " + record.description }, fullName, domain, { publicSites: true });
      if (!hit) { skip("No unambiguous matching work email"); continue; }
      if (!matches.some(item => item.email === hit.email && item.url === hit.url))
        matches.push({ email: hit.email, url: hit.url, excerpt: hit.excerpt, thirdParty: true });
    }
    const partial = !!result.cursor || result.actors.length > 10;
    return { provider: "Bluesky", checked, matches, skipped, status: partial ? "partial" : "checked",
      issue: partial ? "Only the first ten public profiles were reviewed." : undefined };
  } catch {
    return { provider: "Bluesky", checked, matches, skipped, status: "unavailable",
      issue: signal.aborted ? "Bluesky search timed out or stopped." : "Bluesky public search is unavailable." };
  }
}
