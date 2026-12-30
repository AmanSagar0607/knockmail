import { parse, serialize, type DefaultTreeAdapterMap } from "parse5";
import type { MarkdownBlock } from "../network/crawl4ai";
import { assertPublicUrl } from "../network/public-web";
import { inspectSyntax } from "../verification/schema";
import { extractStructuredContacts } from "./structured";

type Node = DefaultTreeAdapterMap["node"];
export { canonical, emailPattern };
type Element = DefaultTreeAdapterMap["element"];
const ignored = new Set(["script", "style", "template", "noscript", "svg"]);
const boundary = new Set(["article", "li", "tr", "dd", "address"]);
const emailPattern = /(?<![\p{L}\p{N}.!#$%&'*+/=?^_{|}~-])[a-z0-9.!#$%&'*+/=?^_{|}~-]{1,64}@[\p{L}\p{N}.-]{1,253}(?![\p{L}\p{N}.-])/giu;
const canonical = (value: string) => value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
const element = (node: Node): node is Element => "tagName" in node;
const attr = (node: Element, key: string) => node.attrs.find(item => item.name === key)?.value;
const hiddenContent = (node: Element) => ignored.has(node.tagName) || node.attrs.some(item => item.name === "hidden" || item.name === "inert" || (item.name === "aria-hidden" && item.value === "true")) ||
  /(?:display\s*:\s*none|visibility\s*:\s*hidden)/i.test(attr(node, "style") ?? "");

// Preserve block boundaries and exclude hidden content before local conversion.
function inlineText(node: Node, depth = 0): string | undefined {
  if (depth > 10) return;
  if (node.nodeName === "#text" && "value" in node) return node.value;
  if (!element(node) || hiddenContent(node) ||
      (depth && !["span", "b", "i", "em", "strong", "wbr", "small", "code"].includes(node.tagName))) return;
  let value = "";
  for (const child of node.childNodes) {
    const part = inlineText(child, depth + 1);
    if (part === undefined || value.length + part.length > 700) return;
    value += part;
  }
  return value;
}

function extractContacts(html: string, pageUrl: string, fullName: string | null, domain: string, blocks?: MarkdownBlock[]) {
  const domainSearch = fullName === null;
  const hidden = (node: Element) => hiddenContent(node) || (!domainSearch && ["nav", "footer"].includes(node.tagName));
  const document = parse(html);
  const texts = new WeakMap<Node, string>();
  const emailCache = new WeakMap<Node, string[]>();
  const headingCount = (node: Node, depth = 0): number => {
    if (depth > 16 || (element(node) && hidden(node))) return 0;
    if (element(node) && /^h[1-6]$/.test(node.tagName)) return 1;
    let count = 0;
    if ("childNodes" in node) for (const child of node.childNodes) {
      count += headingCount(child, depth + 1);
      if (count > 1) return 2;
    }
    return count;
  };
  const text = (node: Node, depth = 0): string => {
    if (depth > 64 || (element(node) && hidden(node))) return "";
    if (texts.has(node)) return texts.get(node)!;
    const value = "value" in node ? node.value : "childNodes" in node
      ? node.childNodes.map(child => text(child, depth + 1)).join(" ") : "";
    const result = value.replace(/\s+/g, " ").trim().slice(0, 1200);
    texts.set(node, result);
    return result;
  };
  const eligibleEmail = (value: string) => {
    const parsed = inspectSyntax(value.replace(/[.,;:]+$/, ""));
    const email = domainSearch ? parsed.email : parsed.email.toLowerCase();
    const [local, host] = email.split("@");
    if (parsed.status !== "valid" || !(host === domain || host?.endsWith(`.${domain}`)) ||
      (!domainSearch && /^(?:info|contact|support|hello|sales|careers|jobs|privacy|admin|office|press|team|noreply|no-reply)$/.test(local))) return undefined;
    return email;
  };
  const mailto = (node: Element) => {
    const href = attr(node, "href");
    if (!href?.toLowerCase().startsWith("mailto:")) return [];
    try { return decodeURIComponent(href.slice(7).split("?")[0]).match(emailPattern) ?? []; }
    catch { return []; }
  };
  const addresses = (node: Node, depth = 0): string[] => {
    if (depth > 16 || (element(node) && hidden(node))) return [];
    if (emailCache.has(node)) return emailCache.get(node)!;
    const values = element(node) ? mailto(node) : "value" in node ? node.value.match(emailPattern) ?? [] : [];
    const result = [...values];
    if ("childNodes" in node) for (const child of node.childNodes) {
      result.push(...addresses(child, depth + 1));
      if (result.length >= 20) break;
    }
    emailCache.set(node, result.slice(0, 20));
    return emailCache.get(node)!;
  };
  const context = (node: Node, email: string) => {
    // Some contact grids use adjacent name and mailto cells without a wrapper.
    if (fullName && element(node) && node.tagName === "a" && node.parentNode &&
        new Set(mailto(node).map(eligibleEmail).filter(Boolean)).size === 1) {
      const siblings = node.parentNode.childNodes;
      let index = siblings.indexOf(node) - 1;
      while (index >= 0) {
        const sibling = siblings[index];
        if (sibling.nodeName !== "#text" || !("value" in sibling) || sibling.value.trim()) break;
        index--;
      }
      const previous = siblings[index];
      if (previous && element(previous) && !hidden(previous) && !addresses(previous).length &&
          canonical(text(previous)) === canonical(fullName)) {
        return `${text(previous)} — ${email}`;
      }
    }
    let current = "parentNode" in node ? node.parentNode : null;
    for (let depth = 0; current && depth < 5; depth++, current = "parentNode" in current ? current.parentNode : null) {
      if (!element(current) || ["body", "html"].includes(current.tagName)) break;
      const value = text(current);
      if (domainSearch) {
        if (value && value.length <= 360) return value.slice(0, 240);
        if (boundary.has(current.tagName) || current.tagName === "div") break;
        continue;
      }
      const emails = new Set(addresses(current).map(eligibleEmail).filter(Boolean));
      const siblings = current.parentNode?.childNodes ?? [];
      const prior = siblings.slice(0, siblings.indexOf(current)).reverse()
        .find(sibling => element(sibling) || ("value" in sibling && sibling.value.trim()));
      if (prior && element(prior) && /^h[1-6]$/.test(prior.tagName) && !hidden(prior)) {
        if (!(` ${canonical(text(prior))} `).includes(` ${canonical(fullName!)} `)) return undefined;
        if (emails.size === 1 && emails.has(email)) return `${text(prior)} — ${email}`;
      }
      const headings = headingCount(current);
      if (value.length <= 700 && headings <= 1 && emails.size === 1 && emails.has(email) &&
        (` ${canonical(value)} `).includes(` ${canonical(fullName!)} `)) return value.slice(0, 240);
      if (headings > 1 || boundary.has(current.tagName) || (headings === 1 && /(?:^|[\s_-])(?:person|member|profile|card)(?:$|[\s_-])/.test(attr(current, "class") ?? ""))) break;
    }
    return domainSearch ? email : undefined;
  };
  const contacts = new Map<string, string>();
  const links = new Map<string, number>();
  const queue: { node: Node; depth: number; linksOnly?: boolean }[] = [{ node: document, depth: 0 }];
  let visited = 0;
  let examined = 0;
  while (queue.length && ++visited <= 20_000) {
    const { node, depth, linksOnly } = queue.pop()!;
    if (depth > 64 || (element(node) && ignored.has(node.tagName))) continue;
    // Responsive menus may be hidden until opened. Follow their public links,
    // while continuing to exclude their contents from contact evidence.
    const skipContacts = linksOnly || (element(node) && hidden(node));
    if (blocks && blocks.length < 30 && !skipContacts && element(node) &&
        ["p", "address", "li", "div", "article", "td"].includes(node.tagName) && node.childNodes.some(element)) {
      const visible = inlineText(node)?.replace(/\s+/g, " ").trim();
      if (visible && visible.split("@").length === 2 && visible !== text(node) &&
          !addresses(node).some(address => eligibleEmail(address))) {
        const fragment = serialize(node);
        if (fragment.length <= 4096) blocks.push({ html: fragment, visible });
      }
    }
    const candidates = skipContacts ? [] : element(node) ? mailto(node) : "value" in node ? node.value.match(emailPattern) ?? [] : [];
    for (const candidate of candidates) {
      if (++examined > 200) break;
      const email = eligibleEmail(candidate);
      const excerpt = email ? context(node, email) : undefined;
      if (email && excerpt) contacts.set(email, excerpt);
    }
    if (element(node) && node.tagName === "a") {
      try {
        const url = new URL(attr(node, "href") ?? "", pageUrl);
        url.hash = "";
        assertPublicUrl(url, domain);
        const label = `${url.pathname} ${text(node)}`;
        const named = !!fullName && canonical(text(node)) === canonical(fullName);
        if ((named || /team|people|staff|leadership|directory|about|contact|profile|bio/i.test(label)) && !/logout|login|sign.?in|delete|remove/i.test(label)) {
          links.set(url.href, named ? 3 : /team|people|staff|directory|leadership/i.test(label) ? 2 : 1);
        }
      } catch { /* Ignore off-site, non-HTTPS and action links. */ }
    }
    if ("childNodes" in node) for (const child of [...node.childNodes].reverse()) queue.push({ node: child, depth: depth + 1, linksOnly: skipContacts });
  }
  const found: { email: string; excerpt: string; engine?: "structured_data" }[] = [...contacts].map(([email, excerpt]) => ({ email, excerpt }));
  for (const item of extractStructuredContacts(html, fullName, domain)) {
    if (!contacts.has(item.email)) found.push(item);
  }
  return {
    contacts: found.slice(0, domainSearch ? 26 : 5),
    preferred: [...links].find(([, rank]) => rank === 3)?.[0],
    links: [...links].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([url]) => url),
  };
}

export function extractPublicContacts(html: string, pageUrl: string, fullName: string, domain: string, blocks?: MarkdownBlock[]) {
  return extractContacts(html, pageUrl, fullName, domain, blocks);
}
export function extractDomainContacts(html: string, pageUrl: string, domain: string, blocks?: MarkdownBlock[]) {
  return extractContacts(html, pageUrl, null, domain, blocks);
}
