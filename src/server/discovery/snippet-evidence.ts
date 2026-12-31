import { z } from "zod";
import { addressKind } from "../../lib/address-kind";
import { inspectSyntax } from "../verification/schema";
import { assertPublicUrl } from "../network/public-web";
import { canonical, emailPattern } from "./extract";
import { normalizeDomain } from "./schema";

const organic = z.object({ link: z.string().max(2048), snippet: z.string().max(4000) });
type Hit = { email: string; url: string; excerpt: string; thirdParty?: true };

export function snippetCandidate(raw: unknown, name: string, domain: string,
  options?: { publicSites: true; title?: string }): Hit | undefined {
  const row = organic.safeParse(raw);
  if (!row.success || (!options?.publicSites && row.data.snippet.length > 2000)) return;
  let url: URL;
  try {
    url = new URL(row.data.link);
    url.hash = "";
    if (options?.publicSites) {
      if (!normalizeDomain("https://" + url.hostname)) return;
      // Strip tracking only; query-based redirects and private account routes are not evidence links.
      for (const key of [...url.searchParams.keys()]) {
        if (/^utm_|^(trk|trackingId|originalSubdomain)$/i.test(key)) url.searchParams.delete(key);
      }
      if (/(?:^|\/)(?:login|signin|sign-in|authwall|checkpoint|messaging|inbox)(?:\/|$)/i.test(url.pathname)) return;
      assertPublicUrl(url, url.hostname);
    } else assertPublicUrl(url, domain);
  } catch { return; }
  const original = row.data.snippet.replace(/\s+/g, " ").trim();
  // Normalize complete, explicitly written separators only; masks/typos/missing characters stay untouched.
  const excerpt = options?.publicSites ? original
    .replace(/(?<=[\p{L}\p{N}])\s*(?:\[\s*at\s*\]|\(\s*at\s*\))\s*(?=[\p{L}\p{N}])/giu, "@")
    .replace(/(?<=[\p{L}\p{N}])\s*(?:\[\s*dot\s*\]|\(\s*dot\s*\))\s*(?=[\p{L}\p{N}])/giu, ".") : original;
  const addresses = excerpt.match(emailPattern);
  if (!addresses || (!options?.publicSites && (addresses.length !== 1 || excerpt.split("@").length !== 2))) return;
  const normalized = (value: string) => value.replace(/\.+$/, "").toLowerCase();
  if (new Set(addresses.map(normalized)).size !== 1) return;
  const parsed = inspectSyntax(addresses[0].replace(/\.+$/, ""));
  if (parsed.status !== "valid" || parsed.domain !== domain || addressKind(parsed.email) === "role") return;
  // Require the name independently of the address, in the same untruncated passage.
  const hasName = (part: string) => (" " + canonical(part.replace(emailPattern, " ")) + " ").includes(" " + name + " ");
  // Only a direct LinkedIn person profile may use its exact owner title as name context.
  // A post title alone cannot transfer an address; the separate post rule below also
  // requires matching author handle, full-name context and an explicit first-name contact reference.
  const owner = options?.title?.split(/\s[-|–—]\s/u)[0];
  const profileOwner = options?.publicSites && /(^|\.)linkedin\.com$/.test(url.hostname) &&
    /^\/in\/[^/]+\/?$/.test(url.pathname) && !!owner && canonical(owner) === name;
  const parts = name.split(" ");
  const first = parts[0], last = parts[parts.length - 1];
  const local = parsed.email.split("@")[0].toLowerCase().replace(/[._-]/g, "");
  // A shortened first-name contact reference may bridge a snippet gap only on
  // an author-owned LinkedIn post, with full-name context and exact initial+surname spelling.
  const postHandle = url.pathname.match(/^\/posts\/([^_/]+)_/u)?.[1]?.replace(/[-.]/g, "").replace(/\d+$/, "");
  const tagAuthor = options?.title?.match(/^#[^|]+\|\s*(.+)$/u)?.[1];
  const postOwner = options?.publicSites && /(^|\.)linkedin\.com$/.test(url.hostname) &&
    postHandle === name.replace(/ /g, "") && hasName(excerpt) && first.length >= 3 && last.length >= 4 &&
    local === first[0] + last && (canonical(options.title ?? "") === name + " posted this" || !!tagAuthor && canonical(tagAuthor) === name);
  const postReference = (part: string) => !!postOwner && ["contact", "connect with", "email", "reach out to"].some(verb =>
    (" " + canonical(part) + " ").includes(" " + verb + " " + first + " " + canonical(parsed.email) + " "));
  const passage = excerpt.split(/…|\.{3,}/u).find(part =>
    part.match(emailPattern)?.some(address => normalized(address) === parsed.email.toLowerCase()) && (hasName(part) || profileOwner || postReference(part)));
  if (!passage) return;
  const nameInPassage = hasName(passage);
  const compatible = [first + last, first[0] + last, last + first, parts.join("")];
  // A published first-name + surname-initial address is compatible spelling, not a generated guess.
  if (options?.publicSites) compatible.push(first + last[0]);
  const direct = " " + canonical(passage) + " ";
  const directlyNamed = ["", "at ", "email "].some(connector => direct.includes(" " + name + " " + connector + canonical(parsed.email) + " "));
  const shortenedSurname = options?.publicSites && nameInPassage && directlyNamed &&
    local.startsWith(first[0]) && local.length >= 6 && local.length < last.length + 1 && last.startsWith(local.slice(1));
  if (!compatible.includes(local) && !shortenedSurname) return;
  const thirdParty = options?.publicSites && url.hostname !== domain && !url.hostname.endsWith("." + domain);
  return { email: parsed.email.toLowerCase(), url: url.href,
    excerpt: (!nameInPassage && postReference(passage) ? "LinkedIn post author title: " + options!.title + " | Search snippet: " + original :
      (nameInPassage ? "" : "Profile title: " + options!.title + " | Search snippet: ") +
      (original === excerpt ? passage.trim() : original + " | Normalized published address: " + parsed.email)),
    ...(thirdParty ? { thirdParty: true as const } : {}) };
}
