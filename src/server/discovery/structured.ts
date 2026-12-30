import { parse, type DefaultTreeAdapterMap } from "parse5";
import { inspectSyntax } from "../verification/schema";
import { addressKind } from "../../lib/address-kind";

type Node = DefaultTreeAdapterMap["node"];
const normal = (s: string) => s.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export function extractStructuredContacts(html: string, fullName: string | null, domain: string) {
  const results: { email: string; excerpt: string; engine: "structured_data" }[] = [];
  const document = parse(html);
  let count = 0, bytes = 0;
  function record(value: Record<string, unknown>) {
    const types = Array.isArray(value["@type"]) ? value["@type"] : [value["@type"]];
    const person = types.some(type => type === "Person" || type === "https://schema.org/Person" || type === "http://schema.org/Person");
    const org = types.some(type => type === "Organization" || type === "https://schema.org/Organization" || type === "http://schema.org/Organization");
    if (fullName ? !person || typeof value.name !== "string" || normal(value.name) !== normal(fullName) : !person && !org) return;
    const emails = Array.isArray(value.email) ? value.email.slice(0, 5) : [value.email];
    for (const raw of emails) {
      if (typeof raw !== "string" || raw.length > 300) continue;
      const parsed = inspectSyntax(raw.replace(/^mailto:/i, ""));
      if (parsed.status !== "valid" || !(parsed.domain === domain || parsed.domain?.endsWith("." + domain)) ||
          (fullName && addressKind(parsed.email) === "role")) continue;
      if (!results.some(item => item.email === parsed.email)) results.push({ email: parsed.email,
        excerpt: `Structured ${person ? "Person" : "Organization"} record: ${String(value.name ?? domain).slice(0, 120)} — ${parsed.email}`, engine: "structured_data" });
    }
  }
  function json(value: unknown, depth = 0, inherited = false) {
    if (++count > 1000 || depth > 12 || !value || typeof value !== "object") return;
    if (Array.isArray(value)) { for (const item of value.slice(0, 200)) json(item, depth + 1, inherited); return; }
    const node = value as Record<string, unknown>;
    const contexts = Array.isArray(node["@context"]) ? node["@context"] : [node["@context"]];
    const schema = inherited || contexts.some(context => typeof context === "string" && /^https?:\/\/schema\.org\/?$/.test(context));
    if (schema) record(node);
    for (const [key, child] of Object.entries(node)) if (key !== "@context") json(child, depth + 1, schema);
  }
  const queue: Node[] = [document];
  let visited = 0;
  while (queue.length && ++visited <= 20000) {
    const node = queue.pop()!;
    if ("attrs" in node && node.attrs.some(a => a.name === "hidden" || a.name === "inert" ||
        (a.name === "aria-hidden" && a.value === "true") || (a.name === "style" && /display\s*:\s*none|visibility\s*:\s*hidden/i.test(a.value)))) continue;
    if ("tagName" in node && node.tagName === "script" && node.attrs.some(a => a.name === "type" && a.value.toLowerCase() === "application/ld+json")) {
      const text = node.childNodes.map(child => "value" in child ? child.value : "").join("");
      bytes += Buffer.byteLength(text);
      if (text.length <= 128000 && bytes <= 512000) { try { json(JSON.parse(text)); } catch { /* Malformed metadata is not evidence. */ } }
    } else if ("childNodes" in node) for (const child of [...node.childNodes].reverse()) queue.push(child);
  }
  return results.slice(0, 25);
}
