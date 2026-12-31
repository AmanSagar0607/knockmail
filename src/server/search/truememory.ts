import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { z } from "zod";

const hits = z.array(z.object({ title: z.string(), url: z.string(), snippet: z.string() })).max(5);
export function webLeads(raw: unknown) {
  const seen = new Set<string>();
  return hits.parse(raw).flatMap(hit => {
    try {
      let url = new URL(hit.url, "https://duckduckgo.com");
      if (["duckduckgo.com", "www.duckduckgo.com"].includes(url.hostname))
        url = new URL(url.searchParams.get("uddg") ?? "");
      if (url.protocol !== "https:" || url.username || url.password || url.port ||
          !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(url.hostname) || url.href.length > 2048) return [];
      url.hash = "";
      if (seen.has(url.href)) return [];
      seen.add(url.href);
      return [{ url: url.href, title: hit.title.slice(0, 250), snippet: hit.snippet.slice(0, 500) }];
    } catch { return []; }
  });
}

export async function trueMemorySearch(q: string, root: string) {
  const endpoint = process.env.TRUEMEMORY_SEARXNG_URL || undefined;
  if (endpoint && !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(endpoint)) throw new Error("Use a loopback SearXNG URL.");
  const provider = endpoint ? "TrueMemory/SearXNG" : "TrueMemory/DuckDuckGo";
  const raw = await new Promise<string>((accept, reject) => {
    const { PATH, SystemRoot, TEMP, TMP, HOME } = process.env;
    const child = execFile("python", ["-I", "-B", resolve("scripts/truememory-search.py"), resolve(root)], {
      timeout: 9000, maxBuffer: 128 * 1024, windowsHide: true,
      env: { NODE_ENV: process.env.NODE_ENV, SEARXNG_URL: endpoint, PATH, SystemRoot, TEMP, TMP, HOME },
    }, (error, stdout) => error ? reject(new Error("TrueMemory unavailable")) : accept(stdout));
    child.stdin?.on("error", reject);
    child.stdin?.end(q);
  });
  const parsed = JSON.parse(raw);
  if (parsed?.error) return { provider, status: "unavailable", reason: parsed.error, leads: [] };
  return { provider, checkedAt: new Date().toISOString(),
    status: "unverified_web_leads", leads: webLeads(parsed) };
}
