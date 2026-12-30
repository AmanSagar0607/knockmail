import { z } from "zod";
import { addressKind } from "../../lib/address-kind";
import { inspectSyntax } from "../verification/schema";
import { assertPublicUrl } from "../network/public-web";
import { canonical, emailPattern } from "./extract";

const organic = z.object({ link: z.string().max(2048), snippet: z.string().max(2000) });
type Hit = { email: string; url: string; excerpt: string };

export function snippetCandidate(raw: unknown, name: string, domain: string): Hit | undefined {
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
