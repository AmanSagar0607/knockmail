import { execFile } from "node:child_process";
import { join } from "node:path";
import { z } from "zod";

export type MarkdownBlock = { html: string; visible: string; fullPage?: boolean };

// One bounded local process per search. Pass no account, API or database credentials.
export async function renderBlocks(blocks: MarkdownBlock[], signal: AbortSignal) {
  const env: NodeJS.ProcessEnv = { NODE_ENV: process.env.NODE_ENV };
  for (const key of ["PATH", "SystemRoot", "TEMP", "TMP", "HOME", "USERPROFILE", "APPDATA", "LOCALAPPDATA"]) {
    if (process.env[key]) env[key] = process.env[key];
  }
  const input = JSON.stringify(blocks.map(block => block.fullPage ? { html: block.html } : block.html));
  if (Buffer.byteLength(input) > 6000000) throw new Error("Markdown input too large");
  signal.throwIfAborted();
  const output = await new Promise<string>((resolve, reject) => {
    const child = execFile(process.platform === "win32" ? "python" : "python3",
      ["-I", "-B", join(process.cwd(), "scripts", "crawl4ai_markdown.py")],
      { env, signal, timeout: 8000, windowsHide: true, maxBuffer: 512000, encoding: "utf8" },
      (error, stdout) => error ? reject(error) : resolve(stdout));
    child.stdin?.on("error", () => child.kill());
    child.stdin?.end(input);
  });
  const lines = z.array(z.string().max(60000)).length(blocks.length).parse(JSON.parse(output));
  // Conversion must preserve visible text. Never let Markdown create an address.
  return lines.map((line, i) => blocks[i].fullPage || line === blocks[i].visible ? line : "");
}

function slug(value: string) {
  return value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function matchesProfilePath(path: string, fullName: string) {
  const name = slug(fullName);
  const leaf = path.split("/").filter(Boolean).at(-1)?.replace(/\.html?$/i, "") ?? "";
  return name.includes(" ") && slug(leaf) === name;
}

export function sitemapLinks(xml: string, domain: string, fullName?: string) {
  const links: string[] = [];
  const profiles: string[] = [];
  const name = slug(fullName ?? "");
  if (!/<urlset(?:\s|>)/i.test(xml) || /<!DOCTYPE/i.test(xml)) return links;
  for (const match of xml.matchAll(/<loc>\s*([^<\s]{1,2048})\s*<\/loc>/gi)) {
    try {
      const url = new URL(match[1]);
      if (url.protocol !== "https:" || url.port || url.search || url.hash || url.username || url.password ||
          ![domain, "www." + domain].includes(url.hostname)) continue;
      const path = decodeURIComponent(url.pathname);
      if (/login|logout|sign.?in|delete|remove|unsubscribe|\/admin/i.test(path)) continue;
      if (/(?:^|[\/_-])(?:team|people|staff|leadership|directory|authors|profiles|about|contact|careers|press|faculty)(?:[\/_.-]|$)/i.test(path)) {
        const exact = matchesProfilePath(path, name);
        const group = exact ? profiles : links;
        if (group.length < 8 && !group.includes(url.href)) group.push(url.href);
        if (profiles.length >= 8 || (!name && links.length >= 8)) break;
      }
    } catch { /* Ignore invalid sitemap entries. */ }
  }
  return [...profiles, ...links].slice(0, 8);
}

// Select one promising child. Indexes are never recursively expanded.
export function selectStaffMap(xml: string, parent: URL) {
  if (!/<sitemapindex(?:\s|>)/i.test(xml) || /<!DOCTYPE/i.test(xml)) return;
  let fallback: URL | undefined;
  for (const entry of xml.matchAll(/<loc>\s*([^<\s]{1,2048})\s*<\/loc>/gi)) {
    try {
      const url = new URL(entry[1]);
      if (url.origin !== parent.origin || url.href === parent.href || url.username || url.password ||
          url.search || url.hash || !/^\/[-a-z0-9_/]*sitemap[-a-z0-9_]*\.xml$/i.test(url.pathname) ||
          /login|logout|sign.?in|delete|remove|unsubscribe|admin/i.test(url.pathname)) continue;
      const parts = url.pathname.toLowerCase().split(/[\/_.-]/);
      if (parts.some(part => ["staff", "team", "people", "faculty", "authors", "leadership", "directory", "profiles"].includes(part))) return url;
      // Product-specific about maps often lead to onboarding pages.
      if (/^\/(?:about|contact|press|company)[/_-]sitemap(?:[-_]\d+)?\.xml$/i.test(url.pathname)) fallback ??= url;
    } catch { /* Malformed entries are ignored. */ }
  }
  return fallback;
}
