import { z } from "zod";
import { addressKind } from "../../lib/address-kind";
import { inspectSyntax } from "../verification/schema";

const normalize = (name: string) => name.normalize("NFC").trim().replace(/\s+/gu, " ").toLowerCase();
const handle = z.string().regex(/^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,99}$/);
const githubList = z.object({ total_count: z.number(), incomplete_results: z.boolean(), items: z.array(z.object({ login: handle })) });
const gitlabList = z.array(z.object({ id: z.number().int().positive(), username: handle, name: z.string() }));
const profile = z.object({ name: z.string().nullable(), email: z.string().nullish(), public_email: z.string().nullish() });

class ProviderError extends Error {}

async function read(url: string, signal: AbortSignal, request: typeof fetch) {
  const response = await request(url, { signal, redirect: "error", cache: "no-store", credentials: "omit",
    headers: {
      ...(url.startsWith("https://gitlab.com/api/v4/") && process.env.DISCOVERY_GITLAB_TOKEN
        ? { "PRIVATE-TOKEN": process.env.DISCOVERY_GITLAB_TOKEN } : {}),
      Accept: "application/json", "User-Agent": "KnockMail" } });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    throw new ProviderError(response.status === 429 || response.headers.get("x-ratelimit-remaining") === "0"
      ? "Rate limit reached. Try later."
      : [401, 403].includes(response.status) ? "Access denied." : "Service unavailable.");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, body = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if ((size += value.byteLength) > 128_000) throw new Error("Response too large");
      body += decoder.decode(value, { stream: true });
    }
    return JSON.parse(body + decoder.decode()) as unknown;
  } finally { await reader.cancel(); }
}

export async function searchProfiles(provider: "GitHub" | "GitLab", name: string, domain: string,
  parent: AbortSignal, request: typeof fetch = fetch) {
  const signal = AbortSignal.any([parent, AbortSignal.timeout(5500)]);
  const matches: { email: string; url: string; excerpt: string }[] = [];
  const skipped: Record<string, number> = {};
  const skip = (reason: string) => { skipped[reason] = (skipped[reason] ?? 0) + 1; };
  let checked = 0, partial = false;
  const github = provider === "GitHub";
  const get = (path: string) => read((github ? "https://api.github.com" : "https://gitlab.com/api/v4") + path, signal, request);
  try {
    const query = encodeURIComponent(normalize(name).replace(/[^\p{L}\p{M} .'-]/gu, " "));
    if (!/\p{L}.*\s+\p{L}/u.test(normalize(name))) throw new Error("Full name required");
    const candidates: { path: string; url: string }[] = [];
    if (github) {
      const list = githubList.parse(await get("/search/users?per_page=3&q=%22" + query + "%22+in:fullname+type:user"));
      partial = list.incomplete_results || list.total_count > 3;
      for (const { login } of list.items.slice(0, 3)) candidates.push({ path: "/users/" + login, url: "https://github.com/" + login });
    } else {
      const list = gitlabList.parse(await get("/users?per_page=10&search=" + query));
      const exact = list.filter(item => normalize(item.name) === normalize(name));
      partial = list.length >= 10 || exact.length > 3;
      for (const item of exact.slice(0, 3)) candidates.push({ path: "/users/" + item.id, url: "https://gitlab.com/" + item.username });
    }
    for (const candidate of candidates) {
      const record = profile.parse(await get(candidate.path));
      checked++;
      const email = github ? record.email : record.public_email;
      if (!record.name || normalize(record.name) !== normalize(name)) { skip("Full name differs"); continue; }
      if (!email) { skip("No public email"); continue; }
      if (/[*…]/u.test(email)) { skip("Masked address"); continue; }
      const parsed = inspectSyntax(email);
      if (parsed.status !== "valid") { skip("Unsupported address"); continue; }
      if (parsed.domain !== domain) { skip("Different email domain"); continue; }
      if (addressKind(parsed.email) === "role") { skip("Shared address"); continue; }
      matches.push({ email: parsed.email, url: candidate.url, excerpt: record.name + " - " + parsed.email });
    }
    return { provider, checked, matches, skipped, issue: partial ? "Only a subset of profiles was reviewed." : undefined, status: partial ? "partial" : "checked" };
  } catch (error) {
    let issue = signal.aborted ? "Search timed out or stopped." : "Could not complete the lookup.";
    if (error instanceof ProviderError) issue = error.message;
    if (!github && issue === "Access denied." && !process.env.DISCOVERY_GITLAB_TOKEN) {
      issue = "Anonymous access denied. The operator can configure GitLab access.";
    }
    return { provider, checked, matches, skipped, issue, status: checked ? "partial" : "unavailable" };
  }
}
