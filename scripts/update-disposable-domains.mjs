import { mkdir, writeFile } from "node:fs/promises";
import { domainToASCII } from "node:url";

// Deliberately pinned. Review the upstream license and diff before changing this revision.
const revision = "5eb01f8b3f0a3b350f0a6100a70e99347e38e656";
const base = `https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/${revision}/`;
async function read(name) {
  const response = await fetch(base + name, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Could not fetch ${name}: ${response.status}`);
  const text = await response.text();
  if (Buffer.byteLength(text) > 1024 * 1024) throw new Error("Upstream snapshot exceeds its size budget");
  return text;
}
const license = await read("LICENSE.txt");
if (!license.includes("CC0 1.0")) throw new Error("Review the upstream license before updating");
const entries = (await read("disposable_email_blocklist.conf")).split(/\r?\n/).map(line => line.trim()).filter(line => line && !line.startsWith("#"));
const domains = [...new Set(entries.map(value => {
  const domain = domainToASCII(value).toLowerCase();
  if (!domain.includes(".") || domain.length > 253 || !domain.split(".").every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) throw new Error("Review an unexpected domain-list entry");
  return domain;
}))].sort();
const metadata = {
  sourceUrl: base + "disposable_email_blocklist.conf", licenseUrl: base + "LICENSE.txt",
  revision, license: "CC0-1.0", retrievedAt: new Date().toISOString(), domainCount: domains.length,
};
await mkdir("src/server/verification/data", { recursive: true });
await writeFile("src/server/verification/data/disposable-domains.json", JSON.stringify({ metadata, domains }, null, 2) + "\n");
await writeFile("src/server/verification/data/LICENSE.txt", license);
console.log(JSON.stringify(metadata));
