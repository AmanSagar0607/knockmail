import { execFile } from "node:child_process";
import { join } from "node:path";
import { z } from "zod";

export type MarkdownBlock = { html: string; visible: string };

// One bounded local process per search. Pass no account, API or database credentials.
export async function renderBlocks(blocks: MarkdownBlock[], signal: AbortSignal) {
  const env: NodeJS.ProcessEnv = { NODE_ENV: process.env.NODE_ENV };
  for (const key of ["PATH", "SystemRoot", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const input = JSON.stringify(blocks.map(block => block.html));
  if (Buffer.byteLength(input) > 512000) throw new Error("Markdown input too large");
  signal.throwIfAborted();
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile(process.platform === "win32" ? "python" : "python3",
      ["-I", "-B", join(process.cwd(), "scripts", "crawl4ai_markdown.py")],
      { env, signal, timeout: 8000, windowsHide: true, maxBuffer: 512000, encoding: "utf8" },
      (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin?.on("error", () => child.kill());
    child.stdin?.end(input);
  });
  const lines = z.array(z.string().max(1000)).length(blocks.length).parse(JSON.parse(output));
  // Conversion must preserve visible text. Never let Markdown create an address.
  return lines.map((line, i) => line === blocks[i].visible ? line : "");
}

export function sitemapLinks(xml: string, domain: string) {
  const links: string[] = [];
  if (!/<urlset(?:\s|>)/i.test(xml) || /<!DOCTYPE/i.test(xml)) return links;
  for (const match of xml.matchAll(/<loc>\s*([^<\s]{1,2048})\s*<\/loc>/gi)) {
    try {
      const url = new URL(match[1]);
      if (url.protocol !== "https:" || url.port || url.search || url.hash || url.username || url.password ||
          ![domain, "www." + domain].includes(url.hostname)) continue;
      const path = decodeURIComponent(url.pathname);
      if (/login|logout|sign.?in|delete|remove|unsubscribe|\/admin/i.test(path)) continue;
      if (/(?:^|[\/_-])(?:team|people|staff|leadership|directory|about|contact|careers|press|faculty)(?:[\/_.-]|$)/i.test(path)) {
        links.push(url.href);
        if (links.length >= 8) break;
      }
    } catch { /* Ignore invalid sitemap entries. */ }
  }
  return links;
}
